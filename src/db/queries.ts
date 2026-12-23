/**
 * D1 database query functions — ported from internal/database/database.go
 *
 * All queries use D1's prepared statement API: db.prepare(sql).bind(...params)
 * D1 is SQLite-compatible, so we use SQLite syntax throughout.
 */

import type {
  Vehicle,
  Paint,
  UserFleetEntry,
  SyncHistory,
  UserLLMConfig,
  AIAnalysis,
  PaintHullRender,
  RenderRef,
} from "../lib/types";
import { armourSetRenderKey, extractSetName, makeSetSlug, parseRewardItemNames } from "../lib/loot-sets";
import { normaliseTitle } from "../lib/titleNorm";
import { ptuShadowExists, resolveTable } from "../lib/ptu";
import { humanizePortName } from "../lib/loadout-format";
import { buyPriceSQL, sellPriceSQL, priceSourceSQL, pricedSQL, buyablePricedSQL } from "../lib/pricing-sql";
import {
  lootRenderJoin, renderCols, renderJoin, renderViewFilter, renderViewRank, toRenderRef, withRender, type RenderCols,
} from "../lib/renders";

// --- Loot summary stats (category-aware card display) ---
// LEFT JOINs to detail tables for key stats shown on item cards.
// Each loot_map row has at most ONE FK set, so only one JOIN produces data per row.
//
// Channel-aware: when isPTU is true, every JOIN target resolves to its ptu_*
// shadow table so summary stats stay within the channel and don't cross-pollinate
// between LIVE and PTU data.
function lootSummaryJoins(isPTU: boolean): string {
  const t = (name: string) => (isPTU ? `ptu_${name}` : name);
  return `
        LEFT JOIN ${t("fps_weapons")} _fw ON _fw.id = lm.fps_weapon_id
        LEFT JOIN ${t("fps_melee")} _fm ON _fm.id = lm.fps_melee_id
        LEFT JOIN ${t("fps_armour")} _fa ON _fa.id = lm.fps_armour_id
        LEFT JOIN ${t("fps_helmets")} _fh ON _fh.id = lm.fps_helmet_id
        LEFT JOIN ${t("fps_clothing")} _fcl ON _fcl.id = lm.fps_clothing_id
        LEFT JOIN ${t("fps_attachments")} _fat ON _fat.id = lm.fps_attachment_id
        LEFT JOIN ${t("fps_utilities")} _fu ON _fu.id = lm.fps_utility_id
        LEFT JOIN ${t("fps_carryables")} _fca ON _fca.id = lm.fps_carryable_id
        LEFT JOIN ${t("vehicle_components")} _vc ON _vc.id = lm.vehicle_component_id
        LEFT JOIN ${t("component_weapons")} _vcw ON _vcw.component_id = _vc.id
        LEFT JOIN ${t("component_powerplants")} _vcp ON _vcp.component_id = _vc.id
        LEFT JOIN ${t("component_coolers")} _vcc ON _vcc.component_id = _vc.id
        LEFT JOIN ${t("component_shields")} _vcs ON _vcs.component_id = _vc.id
        LEFT JOIN ${t("component_quantum_drives")} _vcq ON _vcq.component_id = _vc.id
        LEFT JOIN ${t("ship_missiles")} _sm ON _sm.id = lm.ship_missile_id`;
}

const LOOT_SUMMARY_COLS = `
        COALESCE(_fw.dps, _vcw.dps) as dps,
        COALESCE(_fw.damage_type, _fm.damage_type, _vcw.damage_type) as damage_type,
        COALESCE(_fa.resist_physical, _fh.resist_physical, _fcl.resist_physical) as resist_physical,
        COALESCE(_fa.resist_energy, _fh.resist_energy, _fcl.resist_energy) as resist_energy,
        COALESCE(_fa.resist_distortion, _fh.resist_distortion, _fcl.resist_distortion) as resist_distortion,
        _fh.atmosphere_capacity,
        _vc.size as comp_size, _vc.grade as comp_grade,
        _vcp.power_output, _vcc.cooling_rate, _vcs.shield_hp, _vcs.shield_regen,
        _vcq.quantum_speed, _vcq.quantum_range,
        _sm.tracking_signal, _sm.damage as missile_damage, _sm.lock_time, _sm.speed as missile_speed,
        COALESCE(_fa.storage_capacity, _fcl.storage_capacity) as storage_capacity, _fcl.temperature_range_min, _fcl.temperature_range_max,
        _fat.zoom_scale, _fat.damage_multiplier, _fat.sound_radius_multiplier,
        _fu.heal_amount, _fu.blast_radius as utility_blast_radius, _fu.device_type,
        _fw.rounds_per_minute, _fw.effective_range, _fw.ammo_capacity,
        _fw.fire_modes as weapon_fire_modes,
        _fw.weapon_class,
        COALESCE(_fa.sub_type, _fh.sub_type) as armour_weight,
        _vc.sub_type as comp_sub_type,
        _vc.component_class,
        _fm.damage as melee_damage, _fm.heavy_damage as melee_heavy_damage,
        _fca.mass as carryable_mass, _fca.interaction_type as carryable_interaction`;

// --- Loot JSON "has_*" column expressions ---
// Reusable SQL fragment for SELECT clauses that compute boolean flags from JSON blob columns.
// Each flag is 1 if the JSON column contains actual data, 0 otherwise.
//
// Channel-aware: when isPTU is true, every versioned table referenced here
// (loot_item_locations, terminal_inventory) routes to its ptu_* shadow. This
// keeps channel data hermetic — Task 2's pilot left terminal_inventory shared,
// but terminal_inventory IS in VERSIONED_TABLES, and cross-channel mixing in
// has_shops would silently surface PTU prices on LIVE pages (and vice versa).
function lootHasFlags(isPTU: boolean): string {
  const lil = isPTU ? "ptu_loot_item_locations" : "loot_item_locations";
  const ti = isPTU ? "ptu_terminal_inventory" : "terminal_inventory";
  return `
        EXISTS(SELECT 1 FROM ${lil} lil WHERE lil.loot_map_id = lm.id AND lil.source_type = 'container') as has_containers,
        EXISTS(SELECT 1 FROM ${ti} ti WHERE ti.item_uuid = lm.uuid AND ${pricedSQL("ti")}) as has_shops,
        EXISTS(SELECT 1 FROM ${lil} lil WHERE lil.loot_map_id = lm.id AND lil.source_type = 'npc') as has_npcs,
        EXISTS(SELECT 1 FROM ${lil} lil WHERE lil.loot_map_id = lm.id AND lil.source_type = 'contract') as has_contracts`;
}

// --- Nullable helpers (mirror Go's nullableStr/nullableFloat/nullableInt) ---

function n(val: string | undefined | null): string | null {
  return val ?? null;
}

export async function getAllVehicles(db: D1Database): Promise<Vehicle[]> {
  const result = await db
    .prepare(
      `SELECT v.id, v.uuid, v.slug, v.name, v.class_name,
        v.size, v.size_label, v.focus, v.classification, v.description,
        v.length, v.beam, v.height, v.mass, v.cargo,
        v.crew_min, v.crew_max, v.speed_scm, v.pledge_price, v.on_sale,
        v.image_url, v.image_url_small, v.image_url_medium, v.image_url_large,
        v.pledge_url,
        m.name as manufacturer_name, m.code as manufacturer_code,
        ps.key as production_status,
        ${renderCols("r")}
      FROM vehicles v
      LEFT JOIN manufacturers m ON m.id = v.manufacturer_id
      LEFT JOIN production_statuses ps ON ps.id = v.production_status_id
      ${renderJoin("r", "v.class_name")}
      ORDER BY v.name`,
    )
    .all<RenderCols>();
  return result.results.map(withRender) as unknown as Vehicle[];
}

export async function getVehicleBySlug(db: D1Database, slug: string): Promise<Vehicle | null> {
  const row = await db
    .prepare(
      `SELECT v.id, v.uuid, v.slug, v.name, v.class_name,
        v.size, v.size_label, v.focus, v.classification, v.description,
        v.length, v.beam, v.height, v.mass, v.cargo,
        v.crew_min, v.crew_max, v.speed_scm, v.pledge_price, v.on_sale,
        v.image_url, v.image_url_small, v.image_url_medium, v.image_url_large,
        v.pledge_url,
        m.name as manufacturer_name, m.code as manufacturer_code,
        ps.key as production_status,
        ${renderCols("r")}
      FROM vehicles v
      LEFT JOIN manufacturers m ON m.id = v.manufacturer_id
      LEFT JOIN production_statuses ps ON ps.id = v.production_status_id
      ${renderJoin("r", "v.class_name")}
      WHERE v.slug = ?`,
    )
    .bind(slug)
    .first<RenderCols>();
  return row ? (withRender(row) as unknown as Vehicle) : null;
}

export async function getVehicleCount(db: D1Database): Promise<number> {
  const row = await db.prepare(`SELECT COUNT(*) as count FROM vehicles v`).first<{ count: number }>();
  return row?.count ?? 0;
}

export async function getVehicleIDBySlug(db: D1Database, slug: string): Promise<number | null> {
  const row = await db
    .prepare(`SELECT v.id FROM vehicles v WHERE v.slug = ? LIMIT 1`)
    .bind(slug)
    .first<{ id: number }>();
  return row?.id ?? null;
}

export async function getAllVehicleNameSlugs(
  db: D1Database,
): Promise<Array<{ name: string; slug: string }>> {
  const result = await db.prepare(`SELECT v.name, v.slug FROM vehicles v ORDER BY v.name`).all();
  return result.results as Array<{ name: string; slug: string }>;
}

export async function updateVehicleImages(
  db: D1Database,
  slug: string,
  imageURL: string,
  small: string,
  medium: string,
  large: string,
): Promise<void> {
  await db
    .prepare(
      `UPDATE vehicles SET
        image_url = ?, image_url_small = ?, image_url_medium = ?, image_url_large = ?,
        updated_at = datetime('now')
      WHERE slug = ?`,
    )
    .bind(imageURL, small, medium, large, slug)
    .run();
}

export async function syncVehicleLoaners(
  db: D1Database,
  vehicleID: number,
  loanerSlugs: string[],
): Promise<void> {
  await db.prepare("DELETE FROM vehicle_loaners WHERE vehicle_id = ?").bind(vehicleID).run();

  for (const slug of loanerSlugs) {
    await db
      .prepare(
        "INSERT OR IGNORE INTO vehicle_loaners (vehicle_id, loaner_id) SELECT ?, id FROM vehicles WHERE slug = ?",
      )
      .bind(vehicleID, slug)
      .run();
  }
}

export async function findVehicleIDsBySlugLike(
  db: D1Database,
  pattern: string,
): Promise<number[]> {
  const result = await db
    .prepare(`SELECT v.id FROM vehicles v WHERE v.slug LIKE ?`)
    .bind(pattern)
    .all();
  return result.results.map((r) => (r as { id: number }).id);
}

export async function findVehicleIDsBySlugPrefix(
  db: D1Database,
  prefix: string,
): Promise<number[]> {
  const result = await db
    .prepare(`SELECT v.id FROM vehicles v WHERE v.slug LIKE ?`)
    .bind(prefix + "%")
    .all();
  return result.results.map((r) => (r as { id: number }).id);
}

export async function findVehicleIDsByNameContains(
  db: D1Database,
  term: string,
): Promise<number[]> {
  const result = await db
    .prepare(`SELECT v.id FROM vehicles v WHERE LOWER(v.name) LIKE ?`)
    .bind("%" + term.toLowerCase() + "%")
    .all();
  return result.results.map((r) => (r as { id: number }).id);
}

// ============================================================
// Port Operations
// ============================================================

export async function getShipLoadout(db: D1Database, slug: string): Promise<Record<string, unknown>[]> {
  // Resolve the full weapon hierarchy for each top-level port.
  // Ships can have 1-3 levels: Port → [Gimbal →] [Turret →] WeaponGun.
  // We walk down the tree to find the deepest actual weapon, and return it
  // alongside the mount name (intermediate item) for the parent-child UI.
  //
  // Architecture:
  // 1. ship_ports: all ports for this ship
  // 2. deepest_weapon: recursive walk from each top-level port to find the
  //    deepest WeaponGun (or any real component) at the leaf
  // 3. Main SELECT: top-level ports with mount + weapon resolved

  // Use a recursive CTE to find the deepest "real" component (WeaponGun, Shield, etc.)
  // for each top-level port, walking through any number of intermediate levels
  // (TurretBase → Gimbal → WeaponGun, or just Gimbal → WeaponGun, etc.)
  const result = await db
    .prepare(
      `WITH ship_ports AS (
        SELECT vp.* FROM vehicle_ports vp
        WHERE vp.vehicle_id IN (SELECT v.id FROM vehicles v WHERE v.slug = ? OR v.short_slug = ?)
      ),
      -- Walk from each returned port down to its deepest child with a real component.
      -- Starts from top-level ports AND turret children (which are also returned in results).
      port_tree AS (
        SELECT
          p.id AS root_id,
          p.id AS current_id,
          p.equipped_item_uuid,
          0 AS depth
        FROM ship_ports p
        WHERE p.category_label IS NOT NULL
          AND (
            p.parent_port_id IS NULL
            OR EXISTS (SELECT 1 FROM ship_ports tp WHERE tp.id = p.parent_port_id AND tp.port_type = 'turret' AND tp.parent_port_id IS NULL)
          )
        UNION ALL
        SELECT
          pt.root_id,
          c.id,
          c.equipped_item_uuid,
          pt.depth + 1
        FROM port_tree pt
        JOIN ship_ports c ON c.parent_port_id = pt.current_id
        WHERE pt.depth < 4
      ),
      -- For each root port, find the deepest child that has a WeaponGun component
      deepest AS (
        SELECT
          pt.root_id,
          vc.uuid,
          vc.name, vc.class_name, vc.type, vc.sub_type, vc.size, vc.grade, vc.class,
          cw.dps, cw.damage_per_shot, cw.damage_type, cw.rounds_per_minute,
          cw.projectile_speed, cw.effective_range, cw.heat_per_shot,
          cw.ammo_container_size, vc.power_draw, vc.power_draw_min, cw.fire_modes,
          cs.shield_hp, cs.shield_regen, cs.resist_physical, cs.resist_energy,
          cs.resist_distortion, cs.resist_thermal, cs.regen_delay, cs.downed_regen_delay,
          cp.power_output, cp.overpower_performance, cp.overclock_performance,
          vc.thermal_output, cc.cooling_rate, cc.max_temperature, cc.overheat_temperature,
          cq.quantum_speed, cq.quantum_range, cq.fuel_rate, cq.spool_time,
          cr.radar_range, cr.radar_angle, ct.rotation_speed,
          cw.damage_physical, cw.damage_energy, cw.damage_distortion, cw.damage_thermal,
          cw.penetration, cw.weapon_range,
          cs.resist_physical_min, cs.resist_energy_min, cs.resist_distortion_min, cs.resist_thermal_min,
          cs.absorb_physical_min, cs.absorb_physical_max,
          m.name AS manufacturer_name,
          pt.depth,
          ROW_NUMBER() OVER (PARTITION BY pt.root_id ORDER BY
            CASE WHEN vc.type IN ('WeaponGun', 'Missile') THEN 0
                 WHEN vc.type IN ('MissileLauncher','WeaponDefensive') THEN 1
                 WHEN vc.type IN ('Shield','PowerPlant','Cooler','QuantumDrive','Radar') THEN 0
                 WHEN vc.type = 'Turret' THEN 2
                 ELSE 3 END,
            pt.depth DESC
          ) AS rn
        FROM port_tree pt
        JOIN vehicle_components vc ON vc.uuid = pt.equipped_item_uuid
        LEFT JOIN manufacturers m ON m.id = vc.manufacturer_id
        LEFT JOIN component_powerplants cp ON cp.component_id = vc.id
        LEFT JOIN component_coolers cc ON cc.component_id = vc.id
        LEFT JOIN component_shields cs ON cs.component_id = vc.id
        LEFT JOIN component_quantum_drives cq ON cq.component_id = vc.id
        LEFT JOIN component_weapons cw ON cw.component_id = vc.id
        LEFT JOIN component_turrets ct ON ct.component_id = vc.id
        LEFT JOIN component_radar cr ON cr.component_id = vc.id
        -- Exclude consumable gadget modules (mining/salvage) from deepest-component
        -- resolution so the TOOL HEAD anchors the row (e.g. Baler Salvage Head, not
        -- the scraper inside it) — mirrors mining lasers. The modules render as the
        -- head's gadget slots (component_module_slots / getHeadGadgets) instead.
        WHERE vc.type NOT IN ('Display', 'SeatDashboard', 'Seat', 'SeatAccess', 'SalvageModifier', 'MiningModifier')
      ),
      -- Count real weapons under each root (for turrets: how many guns)
      weapon_count AS (
        SELECT pt.root_id, COUNT(*) AS cnt
        FROM port_tree pt
        JOIN vehicle_components vc ON vc.uuid = pt.equipped_item_uuid
        WHERE vc.type IN ('WeaponGun', 'Missile') AND pt.depth > 0
        GROUP BY pt.root_id
      ),
      -- Count missile slots under missile racks
      missile_count AS (
        SELECT sp.parent_port_id AS rack_id, COUNT(*) AS cnt
        FROM ship_ports sp
        WHERE COALESCE(sp.port_name, sp.name, '') LIKE 'missile_%_attach'
          AND sp.parent_port_id IS NOT NULL
        GROUP BY sp.parent_port_id
      )
      SELECT
        p.id AS port_id,
        p.parent_port_id,
        COALESCE(p.port_name, p.name) AS port_name,
        p.category_label,
        p.port_type,
        p.min_size AS size_min,
        p.max_size AS size_max,
        p.editable,
        -- F501: NULL out "<= PLACEHOLDER =>" / "<= UNINITIALIZED =>" sentinels
        -- that CIG leaves on unpopulated mount rows. Surfacing them as display
        -- text made the Cutlass Black turret hardpoints look broken.
        --
        -- F503: for CountermeasureLauncher components, CIG names them
        -- "<Brand> <Ship> - <Type>" (e.g. "Aegis Gladius - Decoy Launcher")
        -- even when the component is fitted to a different ship (CIG
        -- re-uses the asset). The parent-ship prefix misleads players into
        -- thinking they're looking at Gladius hardware on their Cutlass.
        -- Strip everything up to and including " - " on countermeasure
        -- launcher names; leave other component names untouched.
        CASE
          WHEN mount.name LIKE '<=%=>' THEN NULL
          WHEN COALESCE(d.sub_type, mount.sub_type) = 'CountermeasureLauncher'
            AND mount.name LIKE '% - %'
            THEN SUBSTR(mount.name, INSTR(mount.name, ' - ') + 3)
          ELSE mount.name
        END AS mount_name,
        mount.type AS mount_type,
        CASE
          WHEN COALESCE(d.name, mount.name) LIKE '<=%=>' THEN NULL
          WHEN COALESCE(d.sub_type, mount.sub_type) = 'CountermeasureLauncher'
            AND COALESCE(d.name, mount.name) LIKE '% - %'
            THEN SUBSTR(COALESCE(d.name, mount.name), INSTR(COALESCE(d.name, mount.name), ' - ') + 3)
          ELSE COALESCE(d.name, mount.name)
        END AS child_name,
        CASE
          WHEN COALESCE(d.name, mount.name) LIKE '<=%=>' THEN NULL
          WHEN COALESCE(d.sub_type, mount.sub_type) = 'CountermeasureLauncher'
            AND COALESCE(d.name, mount.name) LIKE '% - %'
            THEN SUBSTR(COALESCE(d.name, mount.name), INSTR(COALESCE(d.name, mount.name), ' - ') + 3)
          ELSE COALESCE(d.name, mount.name)
        END AS component_name,
        COALESCE(d.type, mount.type) AS component_type,
        -- Equipped item uuid (deepest real component, else the mount) — lets the
        -- loadout planner key gadget slots to the actual mining/salvage head.
        COALESCE(d.uuid, mount.uuid) AS component_uuid,
        COALESCE(d.sub_type, mount.sub_type) AS sub_type,
        COALESCE(d.size, mount.size) AS component_size,
        COALESCE(d.grade, mount.grade) AS grade,
        COALESCE(d.dps, mw.dps) AS dps,
        COALESCE(d.damage_per_shot, mw.damage_per_shot) AS damage_per_shot,
        COALESCE(d.damage_type, mw.damage_type) AS damage_type,
        COALESCE(d.rounds_per_minute, mw.rounds_per_minute) AS rounds_per_minute,
        COALESCE(d.projectile_speed, mw.projectile_speed) AS projectile_speed,
        COALESCE(d.effective_range, mw.effective_range) AS effective_range,
        COALESCE(d.ammo_container_size, mw.ammo_container_size) AS ammo_container_size,
        COALESCE(d.shield_hp, ms.shield_hp) AS shield_hp,
        COALESCE(d.shield_regen, ms.shield_regen) AS shield_regen,
        COALESCE(d.resist_physical, ms.resist_physical) AS resist_physical,
        COALESCE(d.resist_energy, ms.resist_energy) AS resist_energy,
        COALESCE(d.resist_distortion, ms.resist_distortion) AS resist_distortion,
        COALESCE(d.resist_thermal, ms.resist_thermal) AS resist_thermal,
        COALESCE(d.regen_delay, ms.regen_delay) AS regen_delay,
        COALESCE(d.downed_regen_delay, ms.downed_regen_delay) AS downed_regen_delay,
        COALESCE(d.power_output, mp.power_output) AS power_output,
        COALESCE(d.overpower_performance, mp.overpower_performance) AS overpower_performance,
        COALESCE(d.overclock_performance, mp.overclock_performance) AS overclock_performance,
        COALESCE(d.thermal_output, mount.thermal_output) AS thermal_output,
        COALESCE(d.cooling_rate, mc2.cooling_rate) AS cooling_rate,
        COALESCE(d.quantum_speed, mq.quantum_speed) AS quantum_speed,
        COALESCE(d.quantum_range, mq.quantum_range) AS quantum_range,
        COALESCE(d.fuel_rate, mq.fuel_rate) AS fuel_rate,
        COALESCE(d.spool_time, mq.spool_time) AS spool_time,
        COALESCE(d.radar_range, mr.radar_range) AS radar_range,
        COALESCE(d.radar_angle, mr.radar_angle) AS radar_angle,
        COALESCE(d.power_draw, mount.power_draw) AS power_draw,
        COALESCE(d.power_draw_min, mount.power_draw_min) AS power_draw_min,
        COALESCE(d.rotation_speed, mt.rotation_speed) AS rotation_speed,
        COALESCE(d.damage_physical, mw.damage_physical, 0) AS damage_physical,
        COALESCE(d.damage_energy, mw.damage_energy, 0) AS damage_energy,
        COALESCE(d.damage_distortion, mw.damage_distortion, 0) AS damage_distortion,
        COALESCE(d.damage_thermal, mw.damage_thermal, 0) AS damage_thermal,
        COALESCE(d.penetration, mw.penetration, 0) AS penetration,
        COALESCE(d.weapon_range, mw.weapon_range, 0) AS weapon_range,
        COALESCE(d.resist_physical_min, ms.resist_physical_min) AS resist_physical_min,
        COALESCE(d.resist_energy_min, ms.resist_energy_min) AS resist_energy_min,
        COALESCE(d.resist_distortion_min, ms.resist_distortion_min) AS resist_distortion_min,
        COALESCE(d.resist_thermal_min, ms.resist_thermal_min) AS resist_thermal_min,
        COALESCE(d.absorb_physical_min, ms.absorb_physical_min) AS absorb_physical_min,
        COALESCE(d.absorb_physical_max, ms.absorb_physical_max) AS absorb_physical_max,
        COALESCE(d.manufacturer_name, mm.name) AS manufacturer_name,
        -- Buyable item class for the Location Planner shop join (#94): prefer the
        -- deepest real component (the actual gun/shield), fall back to the mount.
        COALESCE(d.class_name, mount.class_name) AS class_name,
        ${renderCols("r")}, r.kind AS render_variants_kind, r.item_key AS render_item_key,
        COALESCE(wc.cnt, 0) AS weapon_count,
        COALESCE(mc.cnt, 0) AS missile_count
      FROM ship_ports p
      LEFT JOIN vehicle_components mount ON mount.uuid = p.equipped_item_uuid
      LEFT JOIN manufacturers mm ON mm.id = mount.manufacturer_id
      LEFT JOIN component_powerplants mp ON mp.component_id = mount.id
      LEFT JOIN component_coolers mc2 ON mc2.component_id = mount.id
      LEFT JOIN component_shields ms ON ms.component_id = mount.id
      LEFT JOIN component_quantum_drives mq ON mq.component_id = mount.id
      LEFT JOIN component_weapons mw ON mw.component_id = mount.id
      LEFT JOIN component_turrets mt ON mt.component_id = mount.id
      LEFT JOIN component_radar mr ON mr.component_id = mount.id
      LEFT JOIN deepest d ON d.root_id = p.id AND d.rn = 1
      LEFT JOIN weapon_count wc ON wc.root_id = p.id
      LEFT JOIN missile_count mc ON mc.rack_id = p.id
      ${renderJoin("r", "COALESCE(d.class_name, mount.class_name)")}
      WHERE p.category_label IS NOT NULL
        AND p.port_type IN ('weapon', 'turret', 'missile', 'shield', 'power', 'cooler',
            'quantum_drive', 'jump_drive', 'countermeasure', 'sensor', 'module',
            'personal_storage', 'cargo_grid')
        -- Return top-level ports OR weapon-mount children of turrets OR jump drive children of QD
        AND (
          p.parent_port_id IS NULL
          OR EXISTS (
            SELECT 1 FROM ship_ports tp
            WHERE tp.id = p.parent_port_id AND tp.port_type = 'turret'
              AND tp.parent_port_id IS NULL
          )
          OR (p.port_type = 'jump_drive' AND EXISTS (
            SELECT 1 FROM ship_ports qp
            WHERE qp.id = p.parent_port_id AND qp.port_type = 'quantum_drive'
          ))
        )
        -- Exclude noise components (Display, etc.) and empty child ports
        AND (
          d.root_id IS NOT NULL
          OR (mount.type IS NOT NULL AND mount.type NOT IN ('Display', 'SeatDashboard', 'Seat', 'SeatAccess'))
          OR (p.equipped_item_uuid IS NULL AND p.parent_port_id IS NULL)
          OR (p.equipped_item_uuid IS NOT NULL AND mount.uuid IS NULL)
        )
        -- Exclude individual missile slots (keep the rack)
        AND COALESCE(p.port_name, p.name, '') NOT LIKE 'missile_%_attach'
        -- Exclude individual torpedo storage slots (keep the rack)
        AND COALESCE(p.port_name, p.name, '') NOT LIKE 'hardpoint_torpedo_storage_%'
        -- Exclude access/hatch mechanism ports
        AND COALESCE(p.port_name, p.name, '') NOT LIKE '%_access'
      ORDER BY
        CASE p.category_label
          WHEN 'Weapons' THEN 1 WHEN 'Turrets' THEN 2 WHEN 'Missiles' THEN 3
          WHEN 'Shields' THEN 4 WHEN 'Power' THEN 5 WHEN 'Cooling' THEN 6
          WHEN 'Quantum Drive' THEN 7 WHEN 'Jump Drive' THEN 8
          WHEN 'Countermeasures' THEN 9 WHEN 'Sensors' THEN 10
          WHEN 'Modules' THEN 11 ELSE 20 END,
        p.max_size DESC, p.port_name`,
    )
    .bind(slug, slug)
    .all<RenderCols>();

  const components = result.results.map(withRender) as Record<string, unknown>[];

  // Attach shop availability so the Location Planner (#94) can show where to buy
  // each installed component. Same join the component picker uses: loot_map.uuid
  // → terminal_inventory → terminals → shops, keyed by class_name (LIVE only —
  // getShipLoadout is not PTU-routed). Price = community (latest) when present,
  // else the extracted in-game base price (UEX doesn't list most components).
  // Single IN-query; a ship has <100 ports.
  const classNames = [
    ...new Set(
      components
        .map((c) => (c.class_name as string | null) ?? "")
        .filter(Boolean),
    ),
  ];
  if (classNames.length > 0) {
    const ph = classNames.map(() => "?").join(",");
    const shopRows = await db
      .prepare(
        `SELECT REPLACE(lm.class_name, 'EntityClassDefinition.', '') AS class_name,
                t.shop_name_key AS location_key,
                ROUND(${buyPriceSQL("ti")}) AS buy_price,
                s.display_name AS shop_name, s.location_label
           FROM terminal_inventory ti
           JOIN loot_map lm ON lm.uuid = ti.item_uuid
           JOIN terminals t ON t.id = ti.terminal_id
           LEFT JOIN shops s ON s.id = t.shop_id
          WHERE ${buyablePricedSQL("ti")}
            AND REPLACE(lm.class_name, 'EntityClassDefinition.', '') IN (${ph})`,
      )
      .bind(...classNames)
      .all<{
        class_name: string;
        location_key: string;
        buy_price: number | null;
        shop_name: string | null;
        location_label: string | null;
      }>();

    const shopMap: Record<string, Array<Record<string, unknown>>> = {};
    for (const row of shopRows.results) {
      (shopMap[row.class_name] ??= []).push({
        location_key: row.location_key,
        shop_name:
          row.shop_name ||
          (row.location_key || "").replace(/^Inv_/, "").replace(/_/g, " "),
        location_label: row.location_label,
        buy_price: row.buy_price,
      });
    }
    for (const c of components) {
      c.shops = shopMap[(c.class_name as string) ?? ""] || [];
    }
  } else {
    for (const c of components) c.shops = [];
  }

  // No name-variant fallback by design: CIG reuses one display name across
  // distinct variants (e.g. "MSD-683 Missile Rack" → the Asgard's ship-default
  // mrck_s07_anvl_asgard_16_s03, a 16-rack that isn't sold, vs a buyable 8-rack
  // mrck_s06_behr_octo_s03). Borrowing the same-named variant's price would
  // misrepresent a different component. A component with no shops for its exact
  // class_name is ship stock — the UI labels it "Not Sold or Lootable".

  return components;
}

export async function getShipModules(db: D1Database, slug: string, isPTU = false): Promise<Record<string, unknown>[]> {
  const vm = isPTU ? "ptu_vehicle_modules" : "vehicle_modules";
  const v = isPTU ? "ptu_vehicles" : "vehicles";
  const lm = isPTU ? "ptu_loot_map" : "loot_map";
  const ti = isPTU ? "ptu_terminal_inventory" : "terminal_inventory";
  // Bay modules are UEX-priced items whose loot_map row carries the human name but
  // a NULL class_name, so we link by display_name. `price` is the cheapest effective
  // buy price across terminals (COALESCE latest→base, see pricing-sql). NULL when the
  // module has no UEX item (e.g. Retaliator base bays) → UI shows "—". Additive field.
  // `cargo` is the SCU of the grids in the module's own loadout (NULL = none);
  // vehicles.cargo already includes the default modules, so the UI applies
  // hull + (equipped - default) — see frontend/src/lib/moduleCargo.js.
  const result = await db
    .prepare(
      `SELECT vm.id, vm.uuid, vm.port_name, vm.class_name, vm.display_name,
              vm.size, vm.is_default, vm.has_loadout, vm.cargo,
              (SELECT ROUND(MIN(${buyPriceSQL("ti")}))
                 FROM ${ti} ti
                 JOIN ${lm} lm ON lm.uuid = ti.item_uuid
                WHERE lm.name = vm.display_name AND ${buyablePricedSQL("ti")}) AS price
       FROM ${vm} vm
       WHERE vm.vehicle_id IN (SELECT v.id FROM ${v} v WHERE v.slug = ? OR v.short_slug = ?)
       ORDER BY vm.port_name, vm.is_default DESC, vm.display_name`
    )
    .bind(slug, slug)
    .all();
  return result.results as Record<string, unknown>[];
}

export interface GadgetSlot {
  slot_index: number;
  slot_name: string;
  accepts_tag: string;
  port_tags: string | null;
  min_size: number;
  max_size: number;
  compatible: Record<string, unknown>[];
}

/**
 * Gadget consumable slots inside a tool head (mining laser / salvage head) plus
 * the gadgets compatible with each slot. The head itself is a swappable
 * WeaponMining/SalvageHead component; THIS returns the small consumable modules
 * that slot into it (see component_module_slots, migration 0262).
 *
 * Mining gadgets come from `mining_modules` (rich stats for the Rock Calculator),
 * linked to `loot_map` BY NAME for the purchasable uuid + price (27/28 link; the
 * vehicle built-ins ATLS GEO / ROC fall back to a synthetic `mining-<id>`).
 * Salvage gadgets are `vehicle_components` of type SalvageModifier (already in
 * loot_map by uuid). Returns null when the uuid is not a known component.
 */
export async function getHeadGadgets(
  db: D1Database, headUuid: string, isPTU = false,
): Promise<{ head_uuid: string; head_name: string; head_type: string; kind: "mining" | "salvage" | null; slots: GadgetSlot[] } | null> {
  const vc = isPTU ? "ptu_vehicle_components" : "vehicle_components";
  const mm = isPTU ? "ptu_mining_modules" : "mining_modules";
  const lm = isPTU ? "ptu_loot_map" : "loot_map";
  const ti = isPTU ? "ptu_terminal_inventory" : "terminal_inventory";

  const head = await db
    .prepare(`SELECT id, name, type FROM ${vc} WHERE uuid = ?`)
    .bind(headUuid)
    .first<{ id: number; name: string; type: string }>();
  if (!head) return null;

  const slotRows = await db
    .prepare(`SELECT slot_index, slot_name, accepts_tag, port_tags, min_size, max_size
                FROM component_module_slots WHERE component_id = ? ORDER BY slot_index`)
    .bind(head.id)
    .all<{ slot_index: number; slot_name: string; accepts_tag: string; port_tags: string | null; min_size: number; max_size: number }>();
  const slots = slotRows.results;
  if (slots.length === 0) {
    return { head_uuid: headUuid, head_name: head.name, head_type: head.type, kind: null, slots: [] };
  }

  const isMining = slots.some((s) => s.accepts_tag === "miningConsumable");
  const isSalvage = slots.some((s) => s.accepts_tag === "salvageMount");
  const kind: "mining" | "salvage" | null = isMining ? "mining" : isSalvage ? "salvage" : null;

  // Fetch the candidate pool once, then partition per slot in JS.
  let candidates: Record<string, unknown>[] = [];
  if (isMining) {
    const r = await db
      .prepare(
        `SELECT g.*, ${renderCols("r")}, r.kind AS render_variants_kind, r.item_key AS render_item_key
           FROM (SELECT mm.id, mm.name, mm.size, mm.grade, mm.type,
                mm.damage_multiplier, mm.mod_resistance, mm.mod_optimal_window_size, mm.mod_instability,
                mm.mod_shatter_damage, mm.mod_cluster_factor, mm.mod_optimal_charge_rate,
                mm.mod_catastrophic_charge_rate, mm.mod_filter, mm.charges, mm.lifetime,
                (SELECT lm.uuid FROM ${lm} lm WHERE lm.name = mm.name AND lm.is_deleted = 0 ORDER BY lm.id LIMIT 1) AS loot_uuid,
                (SELECT ROUND(MIN(${buyPriceSQL("ti")})) FROM ${ti} ti
                   JOIN ${lm} lm ON lm.uuid = ti.item_uuid
                  WHERE lm.name = mm.name AND ${buyablePricedSQL("ti")}) AS price
           FROM ${mm} mm WHERE mm.is_deleted = 0) g
           -- The render is the linked loot item's, found by its uuid.
           LEFT JOIN ${lm} glm ON glm.uuid = g.loot_uuid
           ${lootRenderJoin("r", "glm.class_name")}
          ORDER BY g.name`,
      )
      .all<RenderCols & Record<string, unknown>>();
    candidates = r.results.map(withRender).map((m) => ({
      ...m,
      uuid: (m.loot_uuid as string | null) ?? `mining-${m.id}`,
    }));
  } else if (isSalvage) {
    const r = await db
      .prepare(
        `SELECT vc.uuid, vc.name, vc.size, vc.grade, vc.sub_type,
                (SELECT ROUND(MIN(${buyPriceSQL("ti")})) FROM ${ti} ti
                  WHERE ti.item_uuid = vc.uuid AND ${buyablePricedSQL("ti")}) AS price,
                ${renderCols("r")}, r.kind AS render_variants_kind, r.item_key AS render_item_key
           FROM ${vc} vc
           ${renderJoin("r", "vc.class_name")}
          WHERE vc.type = 'SalvageModifier' AND COALESCE(vc.sub_type, '') NOT LIKE '%TractorBeam%'
          ORDER BY vc.name`,
      )
      .all<RenderCols & Record<string, unknown>>();
    // Dedup by name (some scraper modules have duplicate component rows); keep a priced one.
    const byName = new Map<string, Record<string, unknown>>();
    for (const g of r.results.map(withRender)) {
      const prev = byName.get(g.name as string);
      if (!prev || (prev.price == null && g.price != null)) byName.set(g.name as string, g);
    }
    candidates = [...byName.values()];
  }

  const inRange = (size: number, lo: number, hi: number) => size >= lo && size <= hi;
  const slotsOut: GadgetSlot[] = slots.map((s) => {
    const tags = (s.port_tags || "").toLowerCase();
    let compatible = candidates.filter((g) => inRange((g.size as number) ?? 1, s.min_size, s.max_size));
    if (isMining) {
      if (tags.includes("atlsmodifier")) compatible = compatible.filter((g) => g.name === "ATLS GEO Module");
      else if (tags.includes("rocmodifier") || tags.includes("rocdsmodifier")) compatible = compatible.filter((g) => g.name === "ROC Module");
      else compatible = compatible.filter((g) => g.name !== "ATLS GEO Module" && g.name !== "ROC Module");
    }
    return {
      slot_index: s.slot_index,
      slot_name: s.slot_name,
      accepts_tag: s.accepts_tag,
      port_tags: s.port_tags,
      min_size: s.min_size,
      max_size: s.max_size,
      compatible,
    };
  });

  return { head_uuid: headUuid, head_name: head.name, head_type: head.type, kind, slots: slotsOut };
}

export async function getUserOwnedModuleTitles(
  db: D1Database,
  userId: string,
  accountId: number | null,
): Promise<string[]> {
  const result = await db
    .prepare(
      `SELECT DISTINCT title FROM user_pledge_items
       WHERE user_id = ? AND kind = 'Component' AND LOWER(title) LIKE '%module%'${accountId === null ? "" : " AND rsi_account_id = ?"}`
    )
    .bind(...(accountId === null ? [userId] : [userId, accountId]))
    .all<{ title: string }>();
  return result.results.map((r) => r.title);
}

export interface HangarItemRow {
  id: number;
  rsi_account_id: number | null;
  title: string;
  kind: string | null;
  manufacturer_code: string | null;
  manufacturer_name: string | null;
  image_url: string | null;
  custom_name: string | null;
  serial: string | null;
  is_nameable: number;
  sort_order: number;
  pledge_id: number;
  rsi_pledge_id: number;
  pledge_name: string;
  pledge_value: string | null;
  pledge_value_cents: number | null;
  pledge_currency: string | null;
  /** 1 when the owning pledge can be reclaimed for store credit; 0 when not;
   *  null when the item has no pledge row behind it. Belongs to the pledge,
   *  not the item — see the note in getHangarItems. */
  pledge_is_reclaimable: number | null;
  pledge_date_parsed: string | null;
}

/**
 * Every pledge item the user owns, joined to its parent pledge so
 * each row carries the pledge's name + value + date for display.
 * Powers the /hangar page — a literal mirror of RSI's hangar grid.
 *
 * Ordering: newest pledges first (pledge_date_parsed DESC), then by
 * the item's sort_order inside that pledge (preserves RSI's intra-
 * pledge ordering — Ship first, then Insurance, then attributed gear).
 *
 * Returns NULL kind values verbatim so the UI can surface them as
 * "Uncategorised" without losing the row.
 *
 * Image fallback: when `upi.image_url` is NULL (extension didn't
 * capture one — common for newer hangar decorations + FPS gear), we
 * LEFT JOIN `pledge_item_media` by lowercase title and use its
 * `cf_image_url` instead. Scrape value still wins when present.
 */
export async function getUserHangarItems(
  db: D1Database,
  userId: string,
): Promise<HangarItemRow[]> {
  const result = await db
    .prepare(
      `SELECT
         upi.id,
         upi.title,
         upi.kind,
         upi.manufacturer_code,
         upi.manufacturer_name,
         COALESCE(NULLIF(upi.image_url, ''), pim.cf_image_url) AS image_url,
         upi.custom_name,
         upi.serial,
         upi.is_nameable,
         upi.sort_order,
         upi.user_pledge_id AS pledge_id,
         up.rsi_account_id,
         up.rsi_pledge_id,
         up.name AS pledge_name,
         up.value AS pledge_value,
         up.value_cents AS pledge_value_cents,
         up.currency AS pledge_currency,
         -- Reclaiming returns the pledge's value, so melt value IS
         -- pledge_value_cents when this is 1. Note it belongs to the PLEDGE:
         -- every item sharing a pledge repeats it, and melting takes all of
         -- them together. The UI has to say so — a paint bundled with a ship
         -- cannot be melted without losing the ship.
         up.is_reclaimable AS pledge_is_reclaimable,
         up.pledge_date_parsed
       FROM user_pledge_items upi
       JOIN user_pledges up ON up.id = upi.user_pledge_id
       LEFT JOIN pledge_item_media pim ON pim.title_lower = LOWER(upi.title)
       WHERE upi.user_id = ?
       ORDER BY
         COALESCE(up.pledge_date_parsed, '0000-00-00') DESC,
         up.id DESC,
         upi.sort_order ASC,
         upi.id ASC`,
    )
    .bind(userId)
    .all<HangarItemRow>();
  return result.results;
}

// ============================================================
// Paint Operations
// ============================================================

export async function upsertPaint(
  db: D1Database,
  p: Partial<Paint> & { name: string },
): Promise<number> {
  await db
    .prepare(
      `INSERT INTO paints (uuid, name, slug, class_name, description,
        image_url, image_url_small, image_url_medium, image_url_large, raw_data, title_norm, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(class_name) DO UPDATE SET
        name=excluded.name,
        slug=COALESCE(excluded.slug, paints.slug),
        description=COALESCE(excluded.description, paints.description),
        image_url=COALESCE(excluded.image_url, paints.image_url),
        image_url_small=COALESCE(excluded.image_url_small, paints.image_url_small),
        image_url_medium=COALESCE(excluded.image_url_medium, paints.image_url_medium),
        image_url_large=COALESCE(excluded.image_url_large, paints.image_url_large),
        raw_data=COALESCE(excluded.raw_data, paints.raw_data),
        title_norm=excluded.title_norm,
        updated_at=excluded.updated_at`,
    )
    .bind(
      n(p.uuid), p.name, n(p.slug), n(p.class_name), n(p.description),
      n(p.image_url), n(p.image_url_small), n(p.image_url_medium), n(p.image_url_large),
      null, normaliseTitle(p.name),
    )
    .run();

  // Always SELECT — D1's last_row_id is unreliable on upsert UPDATE path
  const row = await db
    .prepare("SELECT id FROM paints WHERE class_name = ?")
    .bind(p.class_name)
    .first<{ id: number }>();
  return row?.id ?? 0;
}

/**
 * LEFT JOIN of the render of paint `p` on its first fitted hull, by vehicle
 * name, among the hulls (paint_vehicles) that have a render of it. One row
 * per paint: the lookup returns a single id. Views as in `renderJoin`.
 */
function firstHullRenderJoin(alias: string): string {
  return `LEFT JOIN item_renders ${alias} ON ${alias}.id = (
    SELECT _hr.id FROM paint_vehicles _hpv
    JOIN vehicles _hv ON _hv.id = _hpv.vehicle_id
    JOIN item_renders _hr ON _hr.item_key = lower(_hv.class_name)
      AND _hr.variant = lower(p.class_name)
      AND ${renderViewFilter("_hr")}
    WHERE _hpv.paint_id = p.id
    ORDER BY _hv.name, ${renderViewRank("_hr")}
    LIMIT 1)`;
}

export async function getAllPaints(db: D1Database): Promise<Paint[]> {
  const paintResult = await db
    .prepare(
      // NULL out placeholder descriptions at query time so the frontend
      // never sees "<= PLACEHOLDER =>" or "<= UNINITIALIZED =>" text.
      `SELECT p.id, p.uuid, p.name, p.slug, p.class_name,
        CASE
          WHEN p.description LIKE '<=%=>' OR p.description LIKE '%PLACEHOLDER%'
            OR p.description LIKE '%UNINITIALIZED%'
          THEN NULL
          ELSE p.description
        END AS description,
        p.image_url, p.image_url_small, p.image_url_medium, p.image_url_large,
        p.created_at, p.updated_at,
        ${renderCols("r")}, r.item_key AS render_item_key
      FROM paints p
      ${firstHullRenderJoin("r")}
      WHERE p.is_base_variant = 0
        -- Synthetic "Standard" liveries (0289) are not items; the ship page lists them.
        AND COALESCE(p.is_standard, 0) = 0
        -- F408: hide paints with no image from the default grid. CIG hasn't
        -- published store images for these yet (mostly ship base liveries
        -- and unreleased concept paints). Showing them as "NO IMAGE" tiles
        -- was visual noise. Items remain queryable via /api/paints/ship/:slug.
        AND (p.image_url IS NOT NULL OR p.image_url_medium IS NOT NULL
             OR p.image_url_small IS NOT NULL OR p.image_url_large IS NOT NULL)
      ORDER BY p.name`,
    )
    .all<RenderCols>();

  const paints: Paint[] = paintResult.results.map((row) => ({
    ...(withRender(row) as unknown as Paint),
    vehicles: [],
  }));

  if (paints.length === 0) return paints;

  const paintIdx = new Map<number, number>();
  paints.forEach((p, i) => paintIdx.set(p.id, i));

  const vResult = await db
    .prepare(
      `SELECT pv.paint_id, v.id, v.name, v.slug
      FROM paint_vehicles pv
      JOIN vehicles v ON v.id = pv.vehicle_id
      ORDER BY pv.paint_id, v.name`,
    )
    .all();

  for (const row of vResult.results) {
    const r = row as { paint_id: number; id: number; name: string; slug: string };
    const idx = paintIdx.get(r.paint_id);
    if (idx !== undefined) {
      paints[idx].vehicles.push({ id: r.id, name: r.name, slug: r.slug });
    }
  }

  return paints;
}

/**
 * Fetch a single paint by slug, including compatible vehicles. Returns null
 * when the slug doesn't resolve — caller should 404. Used by the paints
 * detail page.
 */
export async function getPaintBySlug(
  db: D1Database,
  slug: string,
): Promise<(Paint & {
  manufacturer_code: string | null;
  manufacturer_name: string | null;
  hull_renders: PaintHullRender[];
}) | null> {
  const row = (await db
    .prepare(
      `SELECT p.id, p.uuid, p.name, p.slug, p.class_name,
        CASE
          WHEN p.description LIKE '<=%=>' OR p.description LIKE '%PLACEHOLDER%'
            OR p.description LIKE '%UNINITIALIZED%'
          THEN NULL
          ELSE p.description
        END AS description,
        p.image_url, p.image_url_small, p.image_url_medium, p.image_url_large,
        p.created_at, p.updated_at
      FROM paints p
      WHERE p.slug = ? AND p.is_base_variant = 0 AND COALESCE(p.is_standard, 0) = 0
      LIMIT 1`,
    )
    .bind(slug)
    .first()) as any;

  if (!row) return null;

  const vRes = await db
    .prepare(
      `SELECT v.id, v.name, v.slug, v.image_url,
        COALESCE(rm.name, m.name) AS manufacturer_name,
        COALESCE(rm.code, m.code) AS manufacturer_code,
        ${renderCols("r")}, r.item_key AS render_item_key
       FROM paint_vehicles pv
       JOIN vehicles v ON v.id = pv.vehicle_id
       JOIN paints p ON p.id = pv.paint_id
       LEFT JOIN manufacturers m ON m.id = v.manufacturer_id
       LEFT JOIN vehicles rv ON rv.id = v.replaced_by_vehicle_id
       LEFT JOIN manufacturers rm ON rm.id = rv.manufacturer_id
       ${renderJoin("r", "v.class_name", "p.class_name")}
       WHERE pv.paint_id = ?
       ORDER BY v.name`,
    )
    .bind(row.id)
    .all<RenderCols & { render_item_key: string | null; id: number; name: string; slug: string; image_url: string | null; manufacturer_name: string | null; manufacturer_code: string | null }>();

  const manufacturerName = vRes.results[0]?.manufacturer_name ?? null;
  const manufacturerCode = vRes.results[0]?.manufacturer_code ?? null;

  // The paint on each fitted hull that has a render of it, by vehicle name.
  // The paint's own `render` is the first of them.
  const hullRenders: PaintHullRender[] = [];
  for (const v of vRes.results) {
    const render = toRenderRef(v);
    if (render && v.render_item_key) hullRenders.push({ vehicle_slug: v.slug, vehicle_name: v.name, item_key: v.render_item_key, render });
  }
  const vehicles = vRes.results.map((v) => ({
    id: v.id,
    name: v.name,
    slug: v.slug,
    image_url: v.image_url,
    manufacturer_name: v.manufacturer_name,
    manufacturer_code: v.manufacturer_code,
  }));

  return {
    ...row,
    render: hullRenders[0]?.render ?? null,
    vehicles,
    hull_renders: hullRenders,
    manufacturer_code: manufacturerCode,
    manufacturer_name: manufacturerName,
  } as any;
}

export async function getPaintsForVehicle(db: D1Database, vehicleSlug: string): Promise<Paint[]> {
  const paintResult = await db
    .prepare(
      `SELECT p.id, p.uuid, p.name, p.slug, p.class_name,
        p.description, p.image_url, p.image_url_small, p.image_url_medium, p.image_url_large,
        p.created_at, p.updated_at,
        COALESCE(p.is_standard, 0) AS is_standard,
        MAX(COALESCE(pv.is_default_for_vehicle, 0)) AS is_default,
        ${renderCols("r")}
      FROM paints p
      JOIN paint_vehicles pv ON pv.paint_id = p.id
      JOIN vehicles v ON v.id = pv.vehicle_id
      ${renderJoin("r", "v.class_name", "p.class_name")}
      WHERE p.is_base_variant = 0 AND v.slug = ?
      GROUP BY p.id
      -- The hull's default (its Standard, or a special edition's own livery) leads.
      ORDER BY is_default DESC, p.name`,
    )
    .bind(vehicleSlug)
    .all<RenderCols>();

  const paints: Paint[] = paintResult.results.map((row) => ({
    ...(withRender(row) as unknown as Paint),
    vehicles: [],
  }));

  if (paints.length === 0) return paints;

  const paintIdx = new Map<number, number>();
  paints.forEach((p, i) => paintIdx.set(p.id, i));

  const paintIDs = paints.map((p) => p.id);
  const placeholders = paintIDs.map(() => "?").join(",");
  const vResult = await db
    .prepare(
      `SELECT pv.paint_id, v.id, v.name, v.slug
      FROM paint_vehicles pv
      JOIN vehicles v ON v.id = pv.vehicle_id
      WHERE pv.paint_id IN (${placeholders})
      ORDER BY pv.paint_id, v.name`,
    )
    .bind(...paintIDs)
    .all();

  for (const row of vResult.results) {
    const r = row as { paint_id: number; id: number; name: string; slug: string };
    const idx = paintIdx.get(r.paint_id);
    if (idx !== undefined) {
      paints[idx].vehicles.push({ id: r.id, name: r.name, slug: r.slug });
    }
  }

  return paints;
}

export async function getPaintCount(db: D1Database): Promise<number> {
  const row = await db.prepare("SELECT COUNT(*) as count FROM paints WHERE is_base_variant = 0 AND COALESCE(is_standard, 0) = 0").first<{ count: number }>();
  return row?.count ?? 0;
}

export async function updatePaintImages(
  db: D1Database,
  className: string,
  imageURL: string,
  small: string,
  medium: string,
  large: string,
): Promise<void> {
  await db
    .prepare(
      `UPDATE paints SET
        image_url = ?, image_url_small = ?, image_url_medium = ?, image_url_large = ?,
        updated_at = datetime('now')
      WHERE class_name = ?`,
    )
    .bind(imageURL, small, medium, large, className)
    .run();
}

export async function getPaintsByVehicleSlug(
  db: D1Database,
  vehicleSlug: string,
): Promise<Array<{ name: string; class_name: string; render: RenderRef | null }>> {
  const result = await db
    .prepare(
      `SELECT p.name, p.class_name,
        ${renderCols("r")}
      FROM paints p
      JOIN paint_vehicles pv ON pv.paint_id = p.id
      JOIN vehicles v ON v.id = pv.vehicle_id
      ${renderJoin("r", "v.class_name", "p.class_name")}
      WHERE p.is_base_variant = 0 AND v.slug = ?
      ORDER BY p.name`,
    )
    .bind(vehicleSlug)
    .all<RenderCols & { name: string; class_name: string }>();
  return result.results.map(withRender);
}

export async function getVehicleSlugsWithPaints(db: D1Database): Promise<string[]> {
  const result = await db
    .prepare(
      `SELECT DISTINCT v.slug
      FROM paint_vehicles pv
      JOIN vehicles v ON v.id = pv.vehicle_id
      JOIN paints p ON p.id = pv.paint_id
      WHERE p.is_base_variant = 0
      ORDER BY v.slug`,
    )
    .all();
  return result.results.map((r) => (r as { slug: string }).slug);
}

// ============================================================
// User Fleet Operations
// ============================================================

export async function clearUserFleet(db: D1Database, userID: number): Promise<void> {
  await db.prepare("DELETE FROM user_fleet WHERE user_id = ?").bind(userID).run();
}

export async function getUserFleetCount(db: D1Database, userID: number): Promise<number> {
  const row = await db
    .prepare("SELECT COUNT(*) as count FROM user_fleet WHERE user_id = ?")
    .bind(userID)
    .first<{ count: number }>();
  return row?.count ?? 0;
}

export async function getUserFleet(db: D1Database, userID: number): Promise<UserFleetEntry[]> {
  const result = await db
    .prepare(
      `SELECT uf.id, uf.user_id, uf.vehicle_id, uf.insurance_type_id, uf.warbond, uf.is_loaner,
        uf.pledge_id, uf.pledge_name, uf.pledge_cost, uf.pledge_date, uf.custom_name,
        uf.equipped_paint_id, uf.imported_at,
        COALESCE(rv.name, v.name) as vehicle_name,
        COALESCE(rv.slug, v.slug) as vehicle_slug,
        COALESCE(rv.image_url, v.image_url) as image_url,
        COALESCE(rv.focus, v.focus) as focus,
        COALESCE(rv.size_label, v.size_label) as size_label,
        COALESCE(rv.cargo, v.cargo) as cargo,
        COALESCE(rv.crew_min, v.crew_min) as crew_min,
        COALESCE(rv.crew_max, v.crew_max) as crew_max,
        COALESCE(rv.pledge_price, v.pledge_price) as pledge_price,
        COALESCE(rv.speed_scm, v.speed_scm) as speed_scm,
        COALESCE(rv.classification, v.classification) as classification,
        COALESCE(rm.name, m.name) as manufacturer_name,
        COALESCE(rm.code, m.code) as manufacturer_code,
        it.label as insurance_label, it.duration_months, it.is_lifetime,
        p.name as paint_name,
        COALESCE(rps.key, ps.key) as production_status,
        CASE WHEN v.replaced_by_vehicle_id IS NOT NULL THEN v.name END as original_vehicle_name
      FROM user_fleet uf
      JOIN vehicles v ON v.id = uf.vehicle_id
      LEFT JOIN vehicles rv ON rv.id = v.replaced_by_vehicle_id
      LEFT JOIN manufacturers m ON m.id = v.manufacturer_id
      LEFT JOIN manufacturers rm ON rm.id = rv.manufacturer_id
      LEFT JOIN insurance_types it ON it.id = uf.insurance_type_id
      LEFT JOIN paints p ON p.id = uf.equipped_paint_id
      LEFT JOIN production_statuses ps ON ps.id = v.production_status_id
      LEFT JOIN production_statuses rps ON rps.id = rv.production_status_id
      WHERE uf.user_id = ?
      ORDER BY COALESCE(rv.name, v.name)`,
    )
    .bind(userID)
    .all();

  return result.results as unknown as UserFleetEntry[];
}

// ============================================================
// Insurance Type Operations
// ============================================================

export async function getInsuranceTypeIDByKey(db: D1Database, key: string): Promise<number | null> {
  const row = await db
    .prepare("SELECT id FROM insurance_types WHERE key = ?")
    .bind(key)
    .first<{ id: number }>();
  return row?.id ?? null;
}

export async function loadInsuranceTypes(db: D1Database): Promise<Map<string, number>> {
  const result = await db.prepare("SELECT id, key FROM insurance_types").all();
  const map = new Map<string, number>();
  for (const row of result.results) {
    const r = row as { id: number; key: string };
    map.set(r.key, r.id);
  }
  return map;
}

// --- Fleet queries ---

/**
 * Fleet query for analysis: vehicle characteristics + insurance, no paint or visibility fields.
 * Used by gap analysis and LLM analysis endpoints.
 */
export async function getFleetForAnalysis(
  db: D1Database,
  userId: string,
  accountIds: number[] | null = null,
): Promise<UserFleetEntry[]> {
  const accountJson = accountIds ? JSON.stringify(accountIds) : null;
  const result = await db
    .prepare(
      `SELECT uf.id, uf.vehicle_id, uf.warbond, uf.is_loaner,
        uf.pledge_id, uf.pledge_name, uf.pledge_cost, uf.pledge_date, uf.custom_name,
        uf.rsi_account_id,
        COALESCE(rv.name, v.name) as vehicle_name,
        COALESCE(rv.slug, v.slug) as vehicle_slug,
        COALESCE(rv.focus, v.focus) as focus,
        COALESCE(rv.size_label, v.size_label) as size_label,
        COALESCE(rv.cargo, v.cargo) as cargo,
        COALESCE(rv.crew_min, v.crew_min) as crew_min,
        COALESCE(rv.crew_max, v.crew_max) as crew_max,
        COALESCE(rv.pledge_price, v.pledge_price) as pledge_price,
        COALESCE(rv.speed_scm, v.speed_scm) as speed_scm,
        COALESCE(rv.classification, v.classification) as classification,
        COALESCE(rm.name, m.name) as manufacturer_name,
        COALESCE(rm.code, m.code) as manufacturer_code,
        it.label as insurance_label, it.duration_months, it.is_lifetime,
        COALESCE(rps.key, ps.key) as production_status,
        COALESCE(p.image_url, rv.image_url, v.image_url) as image_url,
        ${renderCols("ir")}
      FROM user_fleet uf
      JOIN vehicles v ON v.id = uf.vehicle_id
      LEFT JOIN vehicles rv ON rv.id = v.replaced_by_vehicle_id
      LEFT JOIN manufacturers m ON m.id = v.manufacturer_id
      LEFT JOIN manufacturers rm ON rm.id = rv.manufacturer_id
      LEFT JOIN insurance_types it ON it.id = uf.insurance_type_id
      LEFT JOIN production_statuses ps ON ps.id = v.production_status_id
      LEFT JOIN production_statuses rps ON rps.id = rv.production_status_id
      LEFT JOIN paints p ON p.id = uf.equipped_paint_id
      -- The hull in its equipped paint, as /api/vehicles shows it.
      ${renderJoin("ir", "COALESCE(rv.class_name, v.class_name)", "COALESCE(p.class_name, '')")}
      WHERE uf.user_id = ?
        AND (? IS NULL OR uf.rsi_account_id IN (SELECT value FROM json_each(?)))
      ORDER BY COALESCE(rv.name, v.name)`,
    )
    .bind(userId, accountJson, accountJson)
    .all<RenderCols & Record<string, unknown>>();
  return result.results.map(withRender) as unknown as UserFleetEntry[];
}

// ============================================================
// Sync History Operations
// ============================================================

export async function insertSyncHistory(
  db: D1Database,
  sourceID: number,
  endpoint: string,
  status: string,
): Promise<number> {
  const result = await db
    .prepare(
      `INSERT INTO sync_history (source_id, endpoint, status, started_at) VALUES (?, ?, ?, strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`,
    )
    .bind(sourceID, endpoint, status)
    .run();
  return result.meta.last_row_id ?? 0;
}

export async function updateSyncHistory(
  db: D1Database,
  id: number,
  status: string,
  count: number,
  errMsg: string,
): Promise<void> {
  await db
    .prepare(
      "UPDATE sync_history SET status = ?, record_count = ?, error_message = ?, completed_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?",
    )
    .bind(status, count, errMsg || null, id)
    .run();
}

export async function getLatestSyncHistory(db: D1Database): Promise<SyncHistory[]> {
  const result = await db
    .prepare(
      `SELECT sh.id, sh.source_id, sh.endpoint, sh.status, sh.record_count,
        sh.error_message, sh.started_at, sh.completed_at,
        ss.label as source_label
      FROM sync_history sh
      LEFT JOIN sync_sources ss ON ss.id = sh.source_id
      ORDER BY sh.started_at DESC LIMIT 10`,
    )
    .all();
  return result.results as unknown as SyncHistory[];
}

// ============================================================
// User LLM Config Operations
// ============================================================

export async function getUserLLMConfig(db: D1Database, userID: number): Promise<UserLLMConfig | null> {
  const row = await db
    .prepare("SELECT id, user_id, provider, encrypted_api_key, model FROM user_llm_configs WHERE user_id = ? LIMIT 1")
    .bind(userID)
    .first();
  return row as unknown as UserLLMConfig | null;
}

export async function upsertUserLLMConfig(
  db: D1Database,
  userID: number,
  provider: string,
  encryptedKey: string,
  model: string,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO user_llm_configs (user_id, provider, encrypted_api_key, model, updated_at)
      VALUES (?, ?, ?, ?, datetime('now'))
      ON CONFLICT(user_id, provider) DO UPDATE SET
        encrypted_api_key=excluded.encrypted_api_key,
        model=excluded.model,
        updated_at=excluded.updated_at`,
    )
    .bind(userID, provider, encryptedKey, model)
    .run();
}

export async function clearUserLLMConfigs(db: D1Database, userID: number): Promise<void> {
  await db.prepare("DELETE FROM user_llm_configs WHERE user_id = ?").bind(userID).run();
}

// ============================================================
// AI Analysis Operations
// ============================================================

export async function saveAIAnalysis(
  db: D1Database,
  userID: number,
  provider: string,
  model: string,
  vehicleCount: number,
  analysis: string,
): Promise<number> {
  const result = await db
    .prepare("INSERT INTO ai_analyses (user_id, provider, model, vehicle_count, analysis) VALUES (?, ?, ?, ?, ?)")
    .bind(userID, provider, model, vehicleCount, analysis)
    .run();
  return result.meta.last_row_id ?? 0;
}

export async function getLatestAIAnalysis(db: D1Database, userID: number): Promise<AIAnalysis | null> {
  const row = await db
    .prepare(
      "SELECT id, user_id, created_at, provider, model, vehicle_count, analysis FROM ai_analyses WHERE user_id = ? ORDER BY created_at DESC LIMIT 1",
    )
    .bind(userID)
    .first();
  return row as unknown as AIAnalysis | null;
}

export async function getAIAnalysisHistory(db: D1Database, userID: number, limit = 50): Promise<AIAnalysis[]> {
  const result = await db
    .prepare(
      `SELECT id, user_id, created_at, provider, model, vehicle_count, analysis
      FROM ai_analyses WHERE user_id = ? ORDER BY created_at DESC LIMIT ?`,
    )
    .bind(userID, limit)
    .all();
  return result.results as unknown as AIAnalysis[];
}

export async function deleteAIAnalysis(db: D1Database, id: number): Promise<void> {
  await db.prepare("DELETE FROM ai_analyses WHERE id = ?").bind(id).run();
}

// ============================================================
// Loot Map Operations
// ============================================================

export interface LootItem {
  id: number;
  uuid: string;
  name: string;
  type: string | null;
  sub_type: string | null;
  rarity: string | null;
  category: string;
  has_containers: number;
  has_shops: number;
  has_npcs: number;
  has_contracts: number;
  manufacturer_name: string | null;
}

export interface WishlistItem extends LootItem {
  locations?: {
    containers: Record<string, unknown>[];
    shops: Record<string, unknown>[];
    npcs: Record<string, unknown>[];
    contracts: Record<string, unknown>[];
  };
  wishlist_quantity: number;
}

export interface CollectionEntry {
  loot_uuid: string;
  quantity: number;
  /** Legacy: best-effort LIVE id, may be null for PTU-only items. */
  loot_map_id: number | null;
}

/**
 * Every game_versions row, newest first — unfiltered.
 *
 * A PTU/EPTU row with `build_number IS NULL` has been purged and has no data
 * behind it; a row whose version is at or below the active LIVE has shipped.
 * Both are still returned here. Filtering is the consumer's job — see
 * `frontend/src/lib/previewChannel.js` for the Preview Channel rules.
 */
export async function getGameVersions(db: D1Database): Promise<{ code: string; channel: string; is_default: number; released_at: string; build_number: string | null }[]> {
  const result = await db
    .prepare(`SELECT code, channel, is_default, released_at, build_number FROM game_versions ORDER BY id DESC`)
    .all<{ code: string; channel: string; is_default: number; released_at: string; build_number: string | null }>();
  return result.results;
}

/**
 * The Item Finder's rule for which loot_map rows a player sees (alias `lm`).
 * Shared by getLootItems and the site search, so both show the same items.
 * lil, ti: the loot_item_locations and terminal_inventory table names for the
 * channel (ptu_ prefixed on PTU).
 */
export function lootVisibleWhere(lil: string, ti: string): string {
  return `lm.name NOT IN ('<= PLACEHOLDER =>')
        AND lm.name NOT LIKE 'EntityClassDefinition.%'
        AND (lm.type IS NOT NULL AND lm.type != '' OR lm.category IS NOT NULL)
        AND COALESCE(lm.type, '') NOT IN (
          'NOITEM_Vehicle','UNDEFINED',
          'Char_Skin_Color','Char_Head_Hair','Char_Hair_Color',
          'Char_Head_Eyes','Char_Body','Char_Head_Eyelash',
          'Currency','MobiGlas'
        )
        -- Hide rows the pipeline marked deleted in a recent patch. The
        -- column defaults to 0 so historical rows are unaffected; the
        -- filter is defensive for when CIG drops items in 4.x.x patches.
        AND COALESCE(lm.is_deleted, 0) = 0
        -- F248: hide placeholder items + NPC-only Vanduul ship components
        -- that clutter the main grid. Kept lootable VCK-1 blade variants
        -- (category='weapon') and excluded only the Vanduul ship components /
        -- utilities that aren't player-accessible. Null-safe so rows
        -- without a class_name (test seeds, legacy rows) still pass.
        AND (lm.class_name IS NULL OR lm.class_name NOT LIKE '%_placeholder_%')
        AND NOT (lm.class_name LIKE 'vncl_%' AND lm.category IN ('ship_component', 'ship_weapon'))
        -- Built-in ship parts (hull armour, doors, seats, beds, fixed turrets, tanks) load as
        -- untyped ship components and cannot be bought, looted or swapped. Keep an untyped
        -- one only when something sells or drops it.
        AND NOT (lm.category = 'ship_component' AND COALESCE(lm.type, '') = ''
          AND NOT EXISTS(SELECT 1 FROM ${lil} _src WHERE _src.loot_map_id = lm.id)
          AND NOT EXISTS(SELECT 1 FROM ${ti} _sti WHERE _sti.item_uuid = lm.uuid AND ${pricedSQL("_sti")}))`;
}

/**
 * Every listable loot item with its render (see lootRenderJoin: the stock
 * render, or for a weapon finish the base weapon's render of that finish).
 * item_renders has no PTU shadow, so both channels join the same table;
 * lootRenderJoin attaches at most one row per item.
 */
export async function getLootItems(
  db: D1Database,
  isPTU = false,
): Promise<Array<LootItem & { render: RenderRef | null }>> {
  const lm = isPTU ? "ptu_loot_map" : "loot_map";
  const lil = isPTU ? "ptu_loot_item_locations" : "loot_item_locations";
  const ti = isPTU ? "ptu_terminal_inventory" : "terminal_inventory";
  const sql = `SELECT lm.id, lm.uuid, lm.name, lm.type, lm.sub_type, lm.rarity,
        lm.category, lm.manufacturer_name,
        ${lootHasFlags(isPTU)},
        ${LOOT_SUMMARY_COLS},
        ${renderCols("r")}, r.kind AS render_variants_kind, r.item_key AS render_item_key,
        r.variant AS render_variant
      FROM ${lm} lm
      ${lootSummaryJoins(isPTU)}
      ${lootRenderJoin("r", "lm.class_name")}
      WHERE ${lootVisibleWhere(lil, ti)}
      ORDER BY lm.name ASC`;
  const result = await db.prepare(sql).all<LootItem & RenderCols>();
  return result.results.map(withRender);
}

/**
 * Record a user-reported price for an item at a shop. Mirrors the UEX/companion
 * write path: appends an append-only row to price_observations (source='user')
 * and upserts terminal_inventory.latest_* with latest_source='user', so the
 * report surfaces through the same shop-availability query as UEX. The user
 * picks a shop (how players think); we attach to that shop's first terminal —
 * display is by shop, so the exact terminal is immaterial.
 */
export async function reportUserItemPrice(
  db: D1Database,
  uuid: string,
  shopId: number,
  buyPrice: number | null,
  sellPrice: number | null,
  userId: string,
  isPTU = false,
): Promise<{ ok: true } | { error: string; status: 400 | 404 }> {
  const t = (name: string) => (isPTU ? `ptu_${name}` : name);

  const item = await db
    .prepare(`SELECT name FROM ${t("loot_map")} WHERE uuid = ? AND is_deleted = 0`)
    .bind(uuid)
    .first<{ name: string }>();
  if (!item) return { error: "Item not found", status: 404 };

  const term = await db
    .prepare(`SELECT id FROM ${t("terminals")} WHERE shop_id = ? AND is_deleted = 0 ORDER BY id LIMIT 1`)
    .bind(shopId)
    .first<{ id: number }>();
  if (!term) return { error: "That shop has no terminal to attach a price to", status: 400 };

  const gv = await db
    .prepare(`SELECT id FROM game_versions WHERE channel = 'LIVE' AND is_default = 1 LIMIT 1`)
    .first<{ id: number }>();
  const gvId = gv?.id ?? null;

  const stmts: D1PreparedStatement[] = [];
  const obs = (type: "buy" | "sell", price: number) =>
    db
      .prepare(
        `INSERT INTO ${t("price_observations")} (terminal_id, item_uuid, observation_type, price, source, user_id, observed_at)
         VALUES (?, ?, ?, ?, 'user', ?, datetime('now'))`,
      )
      .bind(term.id, uuid, type, price, userId);
  if (buyPrice != null) stmts.push(obs("buy", buyPrice));
  if (sellPrice != null) stmts.push(obs("sell", sellPrice));

  stmts.push(
    db
      .prepare(
        `INSERT INTO ${t("terminal_inventory")}
          (terminal_id, item_uuid, item_type, item_name, latest_buy_price, latest_sell_price, latest_source, latest_observed_at, game_version_id)
         VALUES (?, ?, 'item', ?, ?, ?, 'user', datetime('now'), ?)
         ON CONFLICT(terminal_id, item_uuid) DO UPDATE SET
           latest_buy_price = COALESCE(excluded.latest_buy_price, terminal_inventory.latest_buy_price),
           latest_sell_price = COALESCE(excluded.latest_sell_price, terminal_inventory.latest_sell_price),
           latest_source = 'user',
           latest_observed_at = datetime('now')`,
      )
      .bind(term.id, uuid, item.name, buyPrice, sellPrice, gvId),
  );

  await db.batch(stmts);
  return { ok: true };
}

/**
 * Every typed stat column for a ship component (`vc` = vehicle_components),
 * across the component_* stat tables joined by `componentStatJoins`.
 */
export const COMPONENT_STAT_COLS = `vc.name, vc.type, vc.sub_type, vc.size, vc.grade, vc.description,
        vc.power_draw, vc.thermal_output,
        cp.power_output, cp.overpower_performance, cp.overclock_performance,
        cp.overclock_threshold_min, cp.overclock_threshold_max,
        cc.cooling_rate, cc.max_temperature, cc.overheat_temperature,
        cs.shield_hp, cs.shield_regen, cs.resist_physical, cs.resist_energy,
        cs.resist_distortion, cs.resist_thermal, cs.regen_delay, cs.downed_regen_delay,
        cq.quantum_speed, cq.quantum_range, cq.fuel_rate, cq.spool_time, cq.cooldown_time,
        cq.calibration_rate, cq.engage_speed, cq.stage1_accel, cq.stage2_accel,
        cw.rounds_per_minute, cw.ammo_container_size, cw.damage_per_shot, cw.damage_type,
        cw.projectile_speed, cw.effective_range, cw.dps, cw.heat_per_shot, cw.fire_modes,
        ct.rotation_speed, ct.min_pitch, ct.max_pitch, ct.min_yaw, ct.max_yaw, ct.gimbal_type,
        cth.thrust_force, cth.fuel_burn_rate,
        cr.radar_range, cr.radar_angle,
        ce.qed_range, ce.qed_strength,
        cfn.hydrogen_flow_rate, cfn.quantum_flow_rate, cfn.max_integrity`;

/** LEFT JOINs from `vc` to each component_* stat table. `t` resolves LIVE/PTU table names. */
export function componentStatJoins(t: (name: string) => string = (n) => n): string {
  return `LEFT JOIN ${t("component_powerplants")} cp ON cp.component_id = vc.id
      LEFT JOIN ${t("component_coolers")} cc ON cc.component_id = vc.id
      LEFT JOIN ${t("component_shields")} cs ON cs.component_id = vc.id
      LEFT JOIN ${t("component_quantum_drives")} cq ON cq.component_id = vc.id
      LEFT JOIN ${t("component_weapons")} cw ON cw.component_id = vc.id
      LEFT JOIN ${t("component_turrets")} ct ON ct.component_id = vc.id
      LEFT JOIN ${t("component_thrusters")} cth ON cth.component_id = vc.id
      LEFT JOIN ${t("component_radar")} cr ON cr.component_id = vc.id
      LEFT JOIN ${t("component_qed")} ce ON ce.component_id = vc.id
      LEFT JOIN ${t("component_fuel_nozzles")} cfn ON cfn.component_id = vc.id`;
}

/** Every shop selling an item (by class name), cheapest first. Backs GET /api/loadout/cart/shops. */
export async function getComponentShops(
  db: D1Database,
  className: string,
  isPTU = false,
): Promise<{ location_key: string; buy_price: number; shop_name: string; location_label: string | null }[]> {
  const t = (n: string) => resolveTable(n, isPTU);
  const rows = await db
    .prepare(`SELECT t.shop_name_key AS location_key,
                ROUND(${buyPriceSQL("ti")}) AS buy_price,
                COALESCE(s.display_name, REPLACE(REPLACE(t.shop_name_key, 'Inv_', ''), '_', ' ')) AS shop_name,
                s.location_label
         FROM ${t("terminal_inventory")} ti
         JOIN ${t("loot_map")} lm ON lm.uuid = ti.item_uuid
         JOIN ${t("terminals")} t ON t.id = ti.terminal_id
         LEFT JOIN ${t("shops")} s ON s.id = t.shop_id
         WHERE ${buyablePricedSQL("ti")}
           AND REPLACE(lm.class_name, 'EntityClassDefinition.', '') = ?
         ORDER BY ${buyPriceSQL("ti")} ASC`)
    .bind(className)
    .all<{ location_key: string; buy_price: number; shop_name: string; location_label: string | null }>();
  return rows.results;
}

export async function getLootByUuid(db: D1Database, uuid: string, isPTU = false): Promise<Record<string, unknown> | null> {
  // Channel-aware table aliases. Every versioned table this function references
  // routes through `t(...)`; non-versioned tables (npc_factions, user_*, etc.)
  // stay unprefixed.
  const t = (name: string) => (isPTU ? `ptu_${name}` : name);

  // The render rides along (lootRenderJoin: stock, or the base weapon's render
  // of this finish). The page passes render_variants_kind + render_item_key to
  // GET /api/renders/:kind/:itemKey and preselects render_variant.
  const sql = `SELECT lm.*, ${renderCols("r")}, r.kind AS render_variants_kind, r.item_key AS render_item_key,
        r.variant AS render_variant
      FROM ${t("loot_map")} lm
      ${lootRenderJoin("r", "lm.class_name")}
      WHERE lm.uuid = ?`;
  const row = await db.prepare(sql).bind(uuid).first<Record<string, unknown> & RenderCols>();
  if (!row) return null;

  // Fetch linked item details based on which FK is set
  const item: Record<string, unknown> = withRender(row);
  let details: Record<string, unknown> | null = null;

  if (item.fps_weapon_id) {
    details = await db
      .prepare(`SELECT fw.name, fw.sub_type as type, fw.size, fw.description,
        fw.rounds_per_minute, fw.fire_modes, fw.burst_count, fw.ammo_capacity,
        fw.zoom_factor, fw.item_port_count, fw.damage, fw.damage_type,
        fw.projectile_speed, fw.effective_range, fw.dps,
        COALESCE(fa.display_name, fa.name) as magazine_name, fa.magazine_capacity as magazine_size,
        mag_lm.uuid as magazine_loot_uuid
        FROM ${t("fps_weapons")} fw
        LEFT JOIN ${t("fps_ammo_types")} fa ON fa.uuid = fw.magazine_uuid
        LEFT JOIN ${t("loot_map")} mag_lm ON mag_lm.uuid = fw.magazine_uuid
        WHERE fw.id = ?`)
      .bind(item.fps_weapon_id)
      .first() as Record<string, unknown> | null;
  } else if (item.fps_melee_id) {
    details = await db
      .prepare(`SELECT name, sub_type as type, size, description, damage, heavy_damage, damage_type, attack_types, can_block, can_takedown FROM ${t("fps_melee")} WHERE id = ?`)
      .bind(item.fps_melee_id)
      .first() as Record<string, unknown> | null;
  } else if (item.fps_armour_id) {
    details = await db
      .prepare(`SELECT name, sub_type as type, size, grade, description, resist_physical, resist_energy, resist_distortion, resist_thermal, resist_biochemical, resist_stun, ir_emission, em_emission, item_port_count, storage_capacity FROM ${t("fps_armour")} WHERE id = ?`)
      .bind(item.fps_armour_id)
      .first() as Record<string, unknown> | null;
  } else if (item.fps_attachment_id) {
    details = await db
      .prepare(`SELECT name, sub_type as type, size, description, zoom_scale, second_zoom_scale, damage_multiplier, sound_radius_multiplier FROM ${t("fps_attachments")} WHERE id = ?`)
      .bind(item.fps_attachment_id)
      .first() as Record<string, unknown> | null;
  } else if (item.fps_utility_id) {
    details = await db
      .prepare(`SELECT name, sub_type as type, description, heal_amount, effect_duration, consumable_type, damage, blast_radius, fuse_time, device_type FROM ${t("fps_utilities")} WHERE id = ?`)
      .bind(item.fps_utility_id)
      .first() as Record<string, unknown> | null;
  } else if (item.fps_helmet_id) {
    details = await db
      .prepare(`SELECT name, sub_type as type, size, grade, description, resist_physical, resist_energy, resist_distortion, resist_thermal, resist_biochemical, resist_stun, ir_emission, em_emission, item_port_count, atmosphere_capacity FROM ${t("fps_helmets")} WHERE id = ?`)
      .bind(item.fps_helmet_id)
      .first() as Record<string, unknown> | null;
  } else if (item.fps_clothing_id) {
    details = await db
      .prepare(`SELECT name, slot, sub_type, size, grade, description, resist_physical, resist_energy, resist_distortion, resist_thermal, resist_biochemical, resist_stun, ir_emission, em_emission, storage_capacity, temperature_range_min, temperature_range_max FROM ${t("fps_clothing")} WHERE id = ?`)
      .bind(item.fps_clothing_id)
      .first() as Record<string, unknown> | null;
  } else if (item.fps_carryable_id) {
    details = await db
      .prepare(`SELECT name, sub_type as type, description, mass, interaction_type, value FROM ${t("fps_carryables")} WHERE id = ?`)
      .bind(item.fps_carryable_id)
      .first() as Record<string, unknown> | null;
  } else if (item.consumable_id) {
    details = await db
      .prepare(`SELECT name, type, sub_type, description, uuid FROM ${t("consumables")} WHERE id = ?`)
      .bind(item.consumable_id)
      .first() as Record<string, unknown> | null;
    if (details?.uuid) {
      const effects = await db
        .prepare(`SELECT effect_key, magnitude, duration_seconds FROM ${t("consumable_effects")} WHERE consumable_uuid = ?`)
        .bind(details.uuid as string)
        .all();
      (details as Record<string, unknown>).effects = effects.results;
      delete (details as Record<string, unknown>).uuid;
    }
  }

  // Fallback: magazines have no FK from loot_map — match by UUID to fps_ammo_types
  if (!details && item.sub_type === 'Magazine') {
    details = await db
      .prepare(`SELECT COALESCE(fa.display_name, fa.name) as name, fa.caliber, fa.damage_per_round, fa.damage_type, fa.projectile_speed, fa.magazine_capacity FROM ${t("fps_ammo_types")} fa WHERE fa.uuid = ?`)
      .bind(uuid)
      .first() as Record<string, unknown> | null;
  }

  // Fallback: fetch consumable effects directly by loot_map UUID when consumable_id FK is null
  // (medical pens exist in consumable_effects but not in the consumables table)
  if (!details?.effects && (item.type === 'FPS_Consumable' || item.category === 'Consumable')) {
    const effects = await db
      .prepare(`SELECT effect_key, magnitude, duration_seconds FROM ${t("consumable_effects")} WHERE consumable_uuid = ?`)
      .bind(uuid)
      .all();
    if (effects.results.length > 0) {
      if (!details) details = { name: item.name as string, type: item.type as string, sub_type: item.sub_type as string, description: item.description as string };
      (details as Record<string, unknown>).effects = effects.results;
    }
  }

  if (item.harvestable_id) {
    details = await db
      .prepare(`SELECT name, sub_type as type, description FROM ${t("harvestables")} WHERE id = ?`)
      .bind(item.harvestable_id)
      .first() as Record<string, unknown> | null;
  } else if (item.props_id) {
    details = await db
      .prepare(`SELECT name, type, sub_type, description FROM ${t("props")} WHERE id = ?`)
      .bind(item.props_id)
      .first() as Record<string, unknown> | null;
  } else if (item.vehicle_component_id) {
    details = await db
      .prepare(`SELECT ${COMPONENT_STAT_COLS}
      FROM ${t("vehicle_components")} vc
      ${componentStatJoins(t)}
      WHERE vc.id = ?`)
      .bind(item.vehicle_component_id)
      .first() as Record<string, unknown> | null;
  } else if (item.ship_missile_id) {
    details = await db
      .prepare(`SELECT name, type, sub_type, size, grade, description, missile_type, lock_time, tracking_signal, damage, damage_type, blast_radius, speed, lock_range, ammo_count FROM ${t("ship_missiles")} WHERE id = ?`)
      .bind(item.ship_missile_id)
      .first() as Record<string, unknown> | null;
  }

  // Fallback: undersuit without FK — match by UUID to fps_armour (undersuits are extracted as armour)
  if (!details && item.category === 'undersuit') {
    details = await db
      .prepare(`SELECT name, sub_type as type, size, grade, description, resist_physical, resist_energy, resist_distortion, resist_thermal, resist_biochemical, resist_stun, ir_emission, em_emission, item_port_count FROM ${t("fps_armour")} WHERE uuid = ?`)
      .bind(uuid)
      .first() as Record<string, unknown> | null;
  }

  // Fallback: prop without FK — try props table, then build from loot_map itself
  if (!details && item.category === 'prop') {
    details = await db
      .prepare(`SELECT name, type, sub_type, description FROM ${t("props")} WHERE uuid = ?`)
      .bind(uuid)
      .first() as Record<string, unknown> | null;
    if (!details) {
      // Decorative props (playerdeco_*) — no stat table, create minimal detail from loot_map
      details = { name: item.name as string, type: 'Decoration', description: item.description as string || null };
    }
  }

  // Fallback: paint without FK — paints don't have stat tables
  if (!details && item.category === 'paint') {
    details = { name: item.name as string, type: 'Paint', description: item.description as string || null };
  }

  // Fallback: ship_weapon/ship_component items without FK — match by UUID to vehicle_components
  if (!details && (item.category === 'ship_weapon' || item.category === 'ship_component')) {
    details = await db
      .prepare(`SELECT vc.name, vc.type, vc.sub_type, vc.size, vc.grade, vc.description,
        vc.power_draw, vc.thermal_output,
        cw.rounds_per_minute, cw.ammo_container_size, cw.damage_per_shot, cw.damage_type,
        cw.projectile_speed, cw.effective_range, cw.dps, cw.heat_per_shot, cw.fire_modes,
        cs.shield_hp, cs.shield_regen, cs.resist_physical, cs.resist_energy,
        cp.power_output, cq.quantum_speed, cq.quantum_range,
        cfn.hydrogen_flow_rate, cfn.quantum_flow_rate, cfn.max_integrity
      FROM ${t("vehicle_components")} vc
      LEFT JOIN ${t("component_weapons")} cw ON cw.component_id = vc.id
      LEFT JOIN ${t("component_shields")} cs ON cs.component_id = vc.id
      LEFT JOIN ${t("component_powerplants")} cp ON cp.component_id = vc.id
      LEFT JOIN ${t("component_quantum_drives")} cq ON cq.component_id = vc.id
      LEFT JOIN ${t("component_fuel_nozzles")} cfn ON cfn.component_id = vc.id
      WHERE vc.uuid = ?`)
      .bind(uuid)
      .first() as Record<string, unknown> | null;
  }

  // Fallback: ship_weapon ordnance (bombs/missiles) without FK — match by UUID
  // to ship_missiles. The buy-only bombs (Colossus/Stormburst/Thunderball) get a
  // ship_weapon loot_map row from the UEX backfill with ship_missile_id=NULL, so
  // they miss the vehicle_components fallback above; their stats live here.
  if (!details && item.category === 'ship_weapon') {
    details = await db
      .prepare(`SELECT name, type, sub_type, size, grade, description, missile_type, lock_time, tracking_signal, damage, damage_type, blast_radius, speed, lock_range, ammo_count FROM ${t("ship_missiles")} WHERE uuid = ?`)
      .bind(uuid)
      .first() as Record<string, unknown> | null;
  }

  // Fetch locations from junction table, resolving UUIDs to display names.
  // 9 vestigial cols were dropped in migration 0203 (buy_price/sell_price →
  // terminal_inventory; contract_name/guild/reward_type/reward_amount/reward_max/amount
  // → contracts tables; location_tag → unused). Kept fields: container mechanics,
  // NPC actor/faction, denormalized spawn_locations, core source+location.
  const locations = await db.prepare(`
    SELECT lil.source_type, lil.location_key, lil.container_type,
      lil.per_container, lil.per_roll, lil.rolls, lil.loot_table,
      lil.actor, lil.faction, lil.slot, lil.probability, lil.spawn_locations,
      lil.weight,
      nl.loadout_name as npc_loadout_name,
      nf.name as npc_faction, nf.code as npc_faction_code,
      COALESCE(
        s.name,
        sml.name,
        -- F115: NPC loadout names are raw class-name form
        -- ("SLoadoutAssortment.asd_captain"). Strip the prefix + swap
        -- underscores for spaces so the UI shows "asd captain" instead
        -- of the raw form or the UUID fallback.
        REPLACE(REPLACE(nl.loadout_name, 'SLoadoutAssortment.', ''), '_', ' '),
        lil.location_key
      ) as location_name,
      s.slug as shop_slug, s.location_label as shop_location
    FROM ${t("loot_item_locations")} lil
    LEFT JOIN ${t("shops")} s ON lil.source_type = 'shop' AND s.uuid = lil.location_key
    LEFT JOIN ${t("star_map_locations")} sml ON lil.source_type = 'container' AND sml.uuid = lil.location_key
    LEFT JOIN ${t("npc_loadouts")} nl ON lil.source_type = 'npc' AND nl.uuid = lil.location_key
    LEFT JOIN npc_factions nf ON nf.id = nl.faction_id
    WHERE lil.loot_map_id = ?
    ORDER BY lil.source_type, location_name
  `).bind(item.id).all();

  const locationsByType: Record<string, Record<string, unknown>[]> = { containers: [], shops: [], npcs: [], contracts: [] };
  // Junction NPC rows are noisy (UUID faction fallbacks, the item's own
  // mag/attachment loadout containers, faction-less loadouts). Hold them aside
  // and prefer the clean class_name enrichment below; only fall back to the
  // faction-resolved junction rows when enrichment finds nothing.
  const junctionNpcs: Record<string, unknown>[] = [];
  for (const loc of locations.results) {
    const r = loc as Record<string, unknown>;
    const st = r.source_type as string;
    if (st === 'shop') continue; // Shop data comes from terminal_inventory enrichment below
    if (st === 'npc') { junctionNpcs.push(r); continue; }
    const key = st + 's';
    if (locationsByType[key]) locationsByType[key].push(r);
  }

  // Enrich with shop availability — community (UEX/user) price when present,
  // else the extracted in-game base price. UEX doesn't list most ship
  // components, so latest-only would hide every component's shops. Match THIS
  // exact item (its uuid), not every variant sharing the display name. CIG
  // reuses one name across distinct variants — e.g. "MSD-683 Missile Rack" (a
  // sold 8-rack vs a ship-default 16-rack) — so a name match attributed a
  // sibling variant's shops to an item that isn't itself sold. This keeps the
  // Item Finder's "Where to Buy" consistent with the loadout planner, which
  // matches the exact component (#94).
  const shopAvailability = await db.prepare(`
    SELECT ${buyPriceSQL("ti")} AS buy_price,
           ${sellPriceSQL("ti")} AS sell_price,
           ${priceSourceSQL("ti")} AS price_source,
           ti.uex_date_modified AS uex_date_modified,
           s.name AS shop_name, s.slug AS shop_slug,
           s.location_label, s.display_name
    FROM ${t("terminal_inventory")} ti
    JOIN ${t("terminals")} term ON term.id = ti.terminal_id
    JOIN ${t("shops")} s ON s.id = term.shop_id
    WHERE ti.item_uuid = ?
      AND ${pricedSQL("ti")}
    ORDER BY s.location_label, s.name
  `).bind(item.uuid).all();

  for (const shop of shopAvailability.results) {
    const r = shop as Record<string, unknown>;
    locationsByType.shops.push({
      source_type: 'shop',
      location_key: r.shop_slug || r.shop_name,
      shop_name: r.display_name || r.shop_name,
      shop_slug: r.shop_slug,
      location_label: r.location_label,
      buy_price: r.buy_price,
      sell_price: r.sell_price,
      price_source: r.price_source,
      uex_date_modified: r.uex_date_modified,
    });
  }

  // Enrich with NPC loadout data — which NPCs wear/carry this item
  const className = item.class_name as string;
  if (className) {
    const itemName = className.replace(/^EntityClassDefinition\./, '');
    const npcLoadouts = await db.prepare(`
      SELECT nl.loadout_name, nf.name as faction_name, nf.code as faction_code,
             nli.port_name, nli.tag
      FROM ${t("npc_loadout_items")} nli
      JOIN ${t("npc_loadouts")} nl ON nl.id = nli.loadout_id
      JOIN npc_factions nf ON nf.id = nl.faction_id
      WHERE nli.item_name = ?
      ORDER BY nf.name, nl.loadout_name
    `).bind(itemName).all();

    if (npcLoadouts.results.length > 0) {
      for (const npc of npcLoadouts.results) {
        const r = npc as Record<string, unknown>;
        locationsByType.npcs.push({
          source_type: 'npc',
          location_key: r.faction_name,
          actor: r.loadout_name,
          faction: r.faction_name,
          faction_code: r.faction_code,
          slot: r.port_name,
          probability: null,
          from_loadout: true,
        });
      }
    }
  }

  // Fallback: only when class_name enrichment produced no NPCs, surface the
  // faction-resolved junction rows (drops UUID-faction / faction-less junk).
  if (locationsByType.npcs.length === 0 && junctionNpcs.length > 0) {
    for (const r of junctionNpcs) {
      if (!r.npc_faction) continue;
      locationsByType.npcs.push({
        source_type: 'npc',
        location_key: r.npc_faction,
        actor: r.npc_loadout_name,
        faction: r.npc_faction,
        faction_code: r.npc_faction_code,
        slot: r.slot,
        probability: r.probability,
        spawn_locations: r.spawn_locations,
        from_loadout: false,
      });
    }
  }

  // The blueprints that make this item, so the detail page can link to them.
  // Matched like the crafted counter: output_item against class_name, any case.
  const blueprints = className
    ? (await db.prepare(`
        SELECT id, craft_time_seconds FROM ${t("crafting_blueprints")}
        WHERE output_item IS NOT NULL AND LOWER(output_item) = LOWER(?)
        ORDER BY id
      `).bind(className).all<{ id: number; craft_time_seconds: number }>()).results
    : [];

  return { ...item, locations: locationsByType, item_details: details, blueprints };
}

export async function getUserLootCollection(db: D1Database, userId: string): Promise<CollectionEntry[]> {
  const result = await db
    .prepare("SELECT loot_uuid, loot_map_id, quantity FROM user_loot_collection WHERE user_id = ?")
    .bind(userId)
    .all<CollectionEntry>();
  return result.results;
}

/**
 * Per-loot-uuid sum of crafted counters across both the deprecated
 * `user_blueprints.crafted_quantity` parent counter and every named
 * `user_blueprint_builds.crafted_quantity` child counter, joined to
 * loot items via blueprint output_item → loot_map.class_name.
 *
 * Covers both LIVE (loot_map + crafting_blueprints) and PTU
 * (ptu_loot_map + ptu_crafting_blueprints). One uuid per channel —
 * the same class_name in both channels resolves to two distinct uuids.
 *
 * Note on double-counting: migration 0226 backfilled
 * user_blueprints.crafted_quantity into a new "Default Build" child
 * row without zeroing the parent. Rows that existed pre-0226 with
 * both a parent counter AND a quality_config will report inflated
 * totals here. Acceptable trade-off — once users move their saves
 * forward in the new UI the per-build counters become the source of
 * truth and the parent counter goes unused.
 */
export async function getUserCraftedByLootUuid(
  db: D1Database,
  userId: string,
): Promise<Record<string, number>> {
  // The PTU shadow tables (ptu_crafting_blueprints / ptu_loot_map) are DROPped
  // by the PTU purge when a cycle ends. Only include the PTU branches when the
  // shadow schema exists, else this LIVE query 500s with "no such table".
  const hasPtu = await ptuShadowExists(db);
  const bpCte = hasPtu
    ? `SELECT uuid, output_item FROM crafting_blueprints
       UNION ALL
       SELECT uuid, output_item FROM ptu_crafting_blueprints`
    : `SELECT uuid, output_item FROM crafting_blueprints`;
  const ptuLootUnion = hasPtu
    ? `UNION ALL
       SELECT plm.uuid AS loot_uuid, SUM(ct.qty) AS crafted
         FROM crafted_totals ct
         JOIN bp ON bp.uuid = ct.blueprint_uuid
         JOIN ptu_loot_map plm ON LOWER(plm.class_name) = LOWER(bp.output_item)
        WHERE bp.output_item IS NOT NULL
        GROUP BY plm.uuid`
    : ``;

  const result = await db
    .prepare(
      `WITH crafted_totals AS (
         SELECT blueprint_uuid, SUM(crafted_quantity) AS qty
         FROM (
           SELECT blueprint_uuid, crafted_quantity
             FROM user_blueprints
            WHERE user_id = ?1 AND crafted_quantity > 0
              AND blueprint_uuid IS NOT NULL
           UNION ALL
           SELECT blueprint_uuid, crafted_quantity
             FROM user_blueprint_builds
            WHERE user_id = ?1 AND crafted_quantity > 0
         )
         GROUP BY blueprint_uuid
       ),
       bp AS (
         ${bpCte}
       )
       SELECT lm.uuid AS loot_uuid, SUM(ct.qty) AS crafted
         FROM crafted_totals ct
         JOIN bp ON bp.uuid = ct.blueprint_uuid
         JOIN loot_map lm ON LOWER(lm.class_name) = LOWER(bp.output_item)
        WHERE bp.output_item IS NOT NULL
        GROUP BY lm.uuid
       ${ptuLootUnion}`,
    )
    .bind(userId)
    .all<{ loot_uuid: string; crafted: number }>();

  const out: Record<string, number> = {};
  for (const row of result.results) {
    out[row.loot_uuid] = (out[row.loot_uuid] ?? 0) + row.crafted;
  }
  return out;
}

export interface SavedBuildEntry {
  id: number;
  name: string;
  crafted: number;
  /** LIVE crafting_blueprints.id for the build's parent blueprint — lets the
   *  Item Finder deep-link a build card back to its Quality Sim. Null for
   *  PTU-only blueprints (not addressable in the LIVE crafting view). */
  blueprintId: number | null;
  /** Per crafting-property-key multiplier (modifiers × the build's quality
   *  config). Type-agnostic; the client maps keys → display stats. */
  multipliers: Record<string, number>;
}

/**
 * Saved builds per loot item, for the Item Finder. Unlike
 * getUserCraftedByLootUuid (which sums crafted_quantity > 0), this returns ALL
 * the user's saved builds — including made=0 — with their name, made count, and
 * the per-stat multipliers from the build's quality config, so the Item Finder
 * can render each build as its own item card with its tuned stats and find it
 * by build name.
 *
 * Maps user_blueprint_builds → blueprint output_item → loot_map.uuid across
 * LIVE (+ PTU when the shadow schema exists). Multipliers come from the LIVE
 * crafting_slot_modifiers (PTU-only blueprint modifiers degrade to base stats).
 * Returns { [loot_uuid]: SavedBuildEntry[] }.
 */
export async function getUserSavedBuildsByLootUuid(
  db: D1Database,
  userId: string,
): Promise<Record<string, SavedBuildEntry[]>> {
  const hasPtu = await ptuShadowExists(db);
  const bpCte = hasPtu
    ? `SELECT id, uuid, output_item FROM crafting_blueprints
       UNION ALL
       SELECT id, uuid, output_item FROM ptu_crafting_blueprints`
    : `SELECT id, uuid, output_item FROM crafting_blueprints`;
  const ptuLootUnion = hasPtu
    ? `UNION ALL
       SELECT plm.uuid AS loot_uuid, ub.id AS build_id, ub.name AS build_name,
              ub.crafted_quantity AS crafted, ub.quality_config_json AS qc,
              ub.blueprint_uuid AS bp_uuid, bp.id AS bp_id
         FROM user_builds ub
         JOIN bp ON bp.uuid = ub.blueprint_uuid
         JOIN ptu_loot_map plm ON LOWER(plm.class_name) = LOWER(bp.output_item)
        WHERE bp.output_item IS NOT NULL`
    : ``;

  const result = await db
    .prepare(
      `WITH user_builds AS (
         SELECT id, blueprint_uuid, name, crafted_quantity, quality_config_json
           FROM user_blueprint_builds
          WHERE user_id = ?1 AND blueprint_uuid IS NOT NULL
       ),
       bp AS (
         ${bpCte}
       )
       SELECT lm.uuid AS loot_uuid, ub.id AS build_id, ub.name AS build_name,
              ub.crafted_quantity AS crafted, ub.quality_config_json AS qc,
              ub.blueprint_uuid AS bp_uuid, bp.id AS bp_id
         FROM user_builds ub
         JOIN bp ON bp.uuid = ub.blueprint_uuid
         JOIN loot_map lm ON LOWER(lm.class_name) = LOWER(bp.output_item)
        WHERE bp.output_item IS NOT NULL
       ${ptuLootUnion}`,
    )
    .bind(userId)
    .all<{
      loot_uuid: string;
      build_id: number;
      build_name: string;
      crafted: number;
      qc: string | null;
      bp_uuid: string;
      bp_id: number;
    }>();

  if (!result.results.length) return {};

  // Fetch the crafting modifiers for the distinct blueprints (LIVE table —
  // blueprint_uuid is denormalised onto crafting_slot_modifiers).
  const bpUuids = [...new Set(result.results.map((r) => r.bp_uuid))];
  const ph = bpUuids.map(() => "?").join(",");
  const modRows = await db
    .prepare(
      `SELECT csm.blueprint_uuid AS bp_uuid, cp.key AS prop_key, csm.slot_index,
              csm.start_quality, csm.end_quality,
              csm.modifier_at_start, csm.modifier_at_end
         FROM crafting_slot_modifiers csm
         JOIN crafting_properties cp ON cp.id = csm.crafting_property_id
        WHERE csm.blueprint_uuid IN (${ph})`,
    )
    .bind(...bpUuids)
    .all<{
      bp_uuid: string;
      prop_key: string;
      slot_index: number;
      start_quality: number;
      end_quality: number;
      modifier_at_start: number;
      modifier_at_end: number;
    }>();

  const modsByBp = new Map<string, typeof modRows.results>();
  for (const m of modRows.results) {
    const list = modsByBp.get(m.bp_uuid) ?? [];
    list.push(m);
    modsByBp.set(m.bp_uuid, list);
  }

  // interpolateModifier (mirrors frontend craftingUtils): linear between
  // start/end quality; clamps outside the range.
  const interp = (m: (typeof modRows.results)[number], q: number): number => {
    if (q <= m.start_quality) return m.modifier_at_start;
    if (q >= m.end_quality) return m.modifier_at_end;
    const t = (q - m.start_quality) / (m.end_quality - m.start_quality);
    return m.modifier_at_start + (m.modifier_at_end - m.modifier_at_start) * t;
  };

  const out: Record<string, SavedBuildEntry[]> = {};
  for (const r of result.results) {
    let cfg: Record<string, number> = {};
    try {
      cfg = r.qc ? JSON.parse(r.qc) : {};
    } catch {
      cfg = {};
    }
    const mods = modsByBp.get(r.bp_uuid) ?? [];
    const multipliers: Record<string, number> = {};
    for (const m of mods) {
      const q = cfg[m.slot_index] ?? cfg[String(m.slot_index)] ?? 500;
      multipliers[m.prop_key] = (multipliers[m.prop_key] ?? 1) * interp(m, q);
    }
    (out[r.loot_uuid] ??= []).push({
      id: r.build_id,
      name: r.build_name,
      crafted: r.crafted ?? 0,
      blueprintId: r.bp_id ?? null,
      multipliers,
    });
  }
  return out;
}

/**
 * Resolve a best-effort LIVE loot_map_id for the given uuid. Returns
 * null if the item only exists in PTU. Legacy column on
 * user_loot_collection / user_loot_wishlist — kept for any consumers
 * not yet migrated to uuid-based reads.
 */
async function resolveLiveLootMapId(db: D1Database, uuid: string): Promise<number | null> {
  const row = await db
    .prepare("SELECT id FROM loot_map WHERE uuid = ? LIMIT 1")
    .bind(uuid)
    .first<{ id: number }>();
  return row?.id ?? null;
}

export async function addToLootCollection(db: D1Database, userId: string, uuid: string): Promise<void> {
  const liveId = await resolveLiveLootMapId(db, uuid);
  await db
    .prepare(
      "INSERT OR IGNORE INTO user_loot_collection (user_id, loot_uuid, loot_map_id, quantity) VALUES (?, ?, ?, 1)",
    )
    .bind(userId, uuid, liveId)
    .run();
}

export async function setLootCollectionQuantity(db: D1Database, userId: string, uuid: string, quantity: number): Promise<void> {
  const liveId = await resolveLiveLootMapId(db, uuid);
  await db
    .prepare(
      `INSERT INTO user_loot_collection (user_id, loot_uuid, loot_map_id, quantity)
       VALUES (?, ?, ?, ?)
       ON CONFLICT (user_id, loot_uuid) DO UPDATE SET
         quantity = excluded.quantity,
         loot_map_id = COALESCE(user_loot_collection.loot_map_id, excluded.loot_map_id)`,
    )
    .bind(userId, uuid, liveId, quantity)
    .run();
}

export async function removeFromLootCollection(db: D1Database, userId: string, uuid: string): Promise<void> {
  await db
    .prepare("DELETE FROM user_loot_collection WHERE user_id = ? AND loot_uuid = ?")
    .bind(userId, uuid)
    .run();
}

export async function getUserLootWishlist(db: D1Database, userId: string, isPTU = false): Promise<WishlistItem[]> {
  const lm = isPTU ? "ptu_loot_map" : "loot_map";
  const lil = isPTU ? "ptu_loot_item_locations" : "loot_item_locations";
  // JOIN by uuid so wishlist rows resolve against either channel's
  // loot_map. Items that don't exist in the active channel just won't
  // appear (they're not lost — switch channel and they'll show up).
  const result = await db
    .prepare(
      `SELECT lm.id, lm.uuid, lm.name, lm.type, lm.sub_type, lm.rarity,
        lm.category, lm.manufacturer_name,
        ${lootHasFlags(isPTU)},
        ${LOOT_SUMMARY_COLS},
        ulw.quantity as wishlist_quantity
      FROM user_loot_wishlist ulw
      JOIN ${lm} lm ON lm.uuid = ulw.loot_uuid
      ${lootSummaryJoins(isPTU)}
      WHERE ulw.user_id = ?
      ORDER BY lm.name ASC`,
    )
    .bind(userId)
    .all();

  const items = result.results as unknown as (WishlistItem & { id: number })[];
  if (items.length === 0) return items;

  // Batch-fetch locations for all wishlist items
  const ids = items.map(i => i.id);
  const placeholders = ids.map(() => '?').join(',');
  const locResult = await db.prepare(
    `SELECT loot_map_id, source_type, location_key, container_type,
      per_container, per_roll, rolls, loot_table,
      actor, faction, slot, probability,
      weight
    FROM ${lil} WHERE loot_map_id IN (${placeholders})`
  ).bind(...ids).all();

  // Group locations by loot_map_id then source_type
  type LocationsByType = { containers: Record<string, unknown>[]; shops: Record<string, unknown>[]; npcs: Record<string, unknown>[]; contracts: Record<string, unknown>[] };
  const locMap = new Map<number, LocationsByType>();
  for (const loc of locResult.results) {
    const r = loc as Record<string, unknown>;
    const mapId = r.loot_map_id as number;
    if (!locMap.has(mapId)) locMap.set(mapId, { containers: [], shops: [], npcs: [], contracts: [] });
    const byType = locMap.get(mapId)!;
    const key = (r.source_type as string) + 's' as keyof LocationsByType;
    if (byType[key]) byType[key].push(r);
  }

  // Attach locations to items
  for (const item of items) {
    item.locations = locMap.get(item.id) ?? { containers: [], shops: [], npcs: [], contracts: [] };
  }

  return items;
}

export async function addToLootWishlist(db: D1Database, userId: string, uuid: string): Promise<void> {
  const liveId = await resolveLiveLootMapId(db, uuid);
  await db
    .prepare(
      "INSERT OR IGNORE INTO user_loot_wishlist (user_id, loot_uuid, loot_map_id, quantity) VALUES (?, ?, ?, 1)",
    )
    .bind(userId, uuid, liveId)
    .run();
}

export async function setLootWishlistQuantity(db: D1Database, userId: string, uuid: string, quantity: number): Promise<void> {
  const liveId = await resolveLiveLootMapId(db, uuid);
  await db
    .prepare(
      `INSERT INTO user_loot_wishlist (user_id, loot_uuid, loot_map_id, quantity)
       VALUES (?, ?, ?, ?)
       ON CONFLICT (user_id, loot_uuid) DO UPDATE SET
         quantity = excluded.quantity,
         loot_map_id = COALESCE(user_loot_wishlist.loot_map_id, excluded.loot_map_id)`,
    )
    .bind(userId, uuid, liveId, quantity)
    .run();
}

export async function removeFromLootWishlist(db: D1Database, userId: string, uuid: string): Promise<void> {
  await db
    .prepare("DELETE FROM user_loot_wishlist WHERE user_id = ? AND loot_uuid = ?")
    .bind(userId, uuid)
    .run();
}

// ============================================================
// Loot Armor Sets
// ============================================================

export interface LootSetSummary {
  slug: string;
  setName: string;
  manufacturer: string | null;
  pieceCount: number;
}

export interface LootSetDetail {
  setName: string;
  manufacturer: string | null;
  pieces: Record<string, unknown>[];
  /** The set's render (item_renders keyed by armourSetRenderKey), or null. */
  render: RenderRef | null;
  /** The item_renders key the set render was matched on (for the large view), or null. */
  render_item_key: string | null;
}

/**
 * The names the game gives unfinished items, as a SQL list: "<= PLACEHOLDER =>"
 * up to 4.x, plain "PLACEHOLDER" from 5.0.0. They are not pieces of any armour
 * set a player can find, so the set list, the set page and the set links all
 * leave them out.
 */
const SET_PLACEHOLDER_NAMES = `'<= PLACEHOLDER =>', 'PLACEHOLDER'`;

export async function getLootSets(
  db: D1Database,
  isPTU = false,
): Promise<LootSetSummary[]> {
  const lm = isPTU ? "ptu_loot_map" : "loot_map";
  const sql = `SELECT lm.id, lm.uuid, lm.name, lm.category, lm.manufacturer_name
    FROM ${lm} lm
    WHERE lm.category IN ('armour', 'helmet', 'undersuit')
      AND lm.name NOT IN (${SET_PLACEHOLDER_NAMES})
      AND lm.category IS NOT NULL AND lm.category != ''
    ORDER BY lm.name ASC`;
  const result = await db.prepare(sql).all();

  const groups = new Map<
    string,
    { setName: string; manufacturer: string | null; count: number }
  >();
  for (const row of result.results) {
    const r = row as { name: string; manufacturer_name: string | null };
    const sn = extractSetName(r.name, r.manufacturer_name);
    if (!sn) continue;
    const slug = makeSetSlug(sn);
    const existing = groups.get(slug);
    if (existing) {
      existing.count++;
      if (!existing.manufacturer && r.manufacturer_name)
        existing.manufacturer = r.manufacturer_name;
    } else {
      groups.set(slug, {
        setName: sn,
        manufacturer: r.manufacturer_name,
        count: 1,
      });
    }
  }

  return [...groups.entries()]
    .map(([slug, g]) => ({
      slug,
      setName: g.setName,
      manufacturer: g.manufacturer,
      pieceCount: g.count,
    }))
    .sort((a, b) => a.setName.localeCompare(b.setName));
}

export async function getLootSetBySlug(
  db: D1Database,
  setSlug: string,
  isPTU = false,
): Promise<LootSetDetail | null> {
  const lmTable = isPTU ? "ptu_loot_map" : "loot_map";
  const fpsArmour = isPTU ? "ptu_fps_armour" : "fps_armour";
  const fpsHelmets = isPTU ? "ptu_fps_helmets" : "fps_helmets";
  const lilTable = isPTU ? "ptu_loot_item_locations" : "loot_item_locations";

  // Find the set's pieces. The slug is computed from each item's name, not
  // stored, so every armour row has to be looked at: read only the columns
  // the slug is built from. Reading every row in full here (2.2 MB a request
  // on 5.0.0-live) is what overloaded D1 when several set pages were opened
  // at once.
  const candidates = await db
    .prepare(
      `SELECT lm.id, lm.name, lm.manufacturer_name
       FROM ${lmTable} lm
       WHERE lm.category IN ('armour', 'helmet', 'undersuit')
         AND lm.name NOT IN (${SET_PLACEHOLDER_NAMES})
         AND lm.category IS NOT NULL AND lm.category != ''
       ORDER BY lm.name ASC`,
    )
    .all<{ id: number; name: string; manufacturer_name: string | null }>();

  const pieceIds: number[] = [];
  let setName: string | null = null;
  let manufacturer: string | null = null;

  for (const candidate of candidates.results) {
    const sn = extractSetName(candidate.name, candidate.manufacturer_name);
    if (!sn) continue;
    if (makeSetSlug(sn) !== setSlug) continue;

    if (!setName) setName = sn;
    if (!manufacturer && candidate.manufacturer_name)
      manufacturer = candidate.manufacturer_name;
    pieceIds.push(candidate.id);
  }

  if (!setName || pieceIds.length === 0) return null;

  // Full rows and has_* flags for the set's own pieces only, kept in the
  // name order found above.
  const pieceRows = await db
    .prepare(
      `SELECT lm.*,
        ${lootHasFlags(isPTU)}
      FROM ${lmTable} lm
      WHERE lm.id IN (SELECT value FROM json_each(?))`,
    )
    .bind(JSON.stringify(pieceIds))
    .all<Record<string, unknown>>();
  const pieceRowById = new Map(pieceRows.results.map((row) => [row.id as number, row]));

  const matchingItems: Record<string, unknown>[] = [];
  const armourIds: number[] = [];
  const helmetIds: number[] = [];

  for (const id of pieceIds) {
    const item = pieceRowById.get(id);
    if (!item) continue;
    matchingItems.push(item);
    if (item.fps_armour_id) armourIds.push(item.fps_armour_id as number);
    if (item.fps_helmet_id) helmetIds.push(item.fps_helmet_id as number);
  }

  // Batch-fetch linked item details (2 queries instead of N)
  const detailMap = new Map<string, Record<string, unknown>>();

  if (armourIds.length > 0) {
    const placeholders = armourIds.map(() => "?").join(",");
    const rows = await db
      .prepare(
        `SELECT id, name, sub_type as type, size, grade, description, resist_physical, resist_energy, resist_distortion, resist_thermal, resist_biochemical, resist_stun, ir_emission, em_emission, item_port_count FROM ${fpsArmour} WHERE id IN (${placeholders})`
      )
      .bind(...armourIds)
      .all();
    for (const r of rows.results) {
      detailMap.set(`armour:${(r as Record<string, unknown>).id}`, r as Record<string, unknown>);
    }
  }

  if (helmetIds.length > 0) {
    const placeholders = helmetIds.map(() => "?").join(",");
    const rows = await db
      .prepare(
        `SELECT id, name, sub_type as type, size, grade, description, resist_physical, resist_energy, resist_distortion, resist_thermal, resist_biochemical, resist_stun, ir_emission, em_emission, item_port_count, atmosphere_capacity FROM ${fpsHelmets} WHERE id IN (${placeholders})`
      )
      .bind(...helmetIds)
      .all();
    for (const r of rows.results) {
      detailMap.set(`helmet:${(r as Record<string, unknown>).id}`, r as Record<string, unknown>);
    }
  }

  // Batch-fetch locations for all set pieces
  const locMap = new Map<number, Record<string, Record<string, unknown>[]>>();
  if (pieceIds.length > 0) {
    const locPlaceholders = pieceIds.map(() => '?').join(',');
    const locResult = await db.prepare(
      `SELECT loot_map_id, source_type, location_key, container_type,
        per_container, actor, faction, slot, probability
      FROM ${lilTable} WHERE loot_map_id IN (${locPlaceholders})`
    ).bind(...pieceIds).all();

    for (const loc of locResult.results) {
      const r = loc as Record<string, unknown>;
      const mapId = r.loot_map_id as number;
      if (!locMap.has(mapId)) locMap.set(mapId, { containers: [], shops: [], npcs: [], contracts: [] });
      const byType = locMap.get(mapId)!;
      const key = (r.source_type as string) + 's';
      if (byType[key]) byType[key].push(r);
    }
  }

  const pieces = matchingItems.map((item) => {
    let details: Record<string, unknown> | null = null;
    if (item.fps_armour_id)
      details = detailMap.get(`armour:${item.fps_armour_id}`) ?? null;
    else if (item.fps_helmet_id)
      details = detailMap.get(`helmet:${item.fps_helmet_id}`) ?? null;
    const locations = locMap.get(item.id as number) ?? { containers: [], shops: [], npcs: [], contracts: [] };
    return { ...item, item_details: details, locations };
  });

  const { render, renderItemKey } = await getArmourSetRender(
    db,
    matchingItems.map((i) => i.class_name as string | null).filter((c): c is string => !!c),
    fpsArmour,
  );

  return { setName, manufacturer, pieces, render, render_item_key: renderItemKey };
}

/**
 * The render of an armour set, keyed by `armourSetRenderKey` of its pieces.
 * Undersuits (fps_armour sub_type 'UNDEFINED') are looked up in `fpsArmour`
 * (fps_armour or its PTU shadow) and left out of the key, unless the set is
 * undersuits only. item_renders has no PTU shadow.
 */
async function getArmourSetRender(
  db: D1Database,
  pieceClassNames: string[],
  fpsArmour: string,
): Promise<{ render: RenderRef | null; renderItemKey: string | null }> {
  const none = { render: null, renderItemKey: null };
  if (pieceClassNames.length === 0) return none;
  const lowered = [...new Set(pieceClassNames.map((c) => c.toLowerCase()))];
  const undersuits = await db
    .prepare(
      `SELECT DISTINCT lower(class_name) AS class_name FROM ${fpsArmour}
       WHERE sub_type = 'UNDEFINED' AND lower(class_name) IN (${lowered.map(() => "?").join(",")})`,
    )
    .bind(...lowered)
    .all<{ class_name: string }>();
  const key = armourSetRenderKey(lowered, undersuits.results.map((u) => u.class_name));
  if (!key) return none;
  const row = await db
    .prepare(
      `SELECT r.hash AS render_hash, r.width AS render_width, r.height AS render_height, r.view AS render_view
       FROM item_renders r
       WHERE r.item_key = ? AND r.variant = '' AND ${renderViewFilter("r")}
       ORDER BY ${renderViewRank("r")}
       LIMIT 1`,
    )
    .bind(key)
    .first<RenderCols>();
  return row ? { render: toRenderRef(row), renderItemKey: key } : none;
}

/**
 * Armour set slug for each named loot item that is an armour set piece.
 * Names are matched exactly against loot_map.name, and the set is resolved
 * with the same extractSetName/makeSetSlug grouping as getLootSets, so a
 * returned slug always opens a real /loot/sets/:slug page.
 */
export async function getArmourSetSlugsByItemName(
  db: D1Database,
  itemNames: string[],
  isPTU = false,
): Promise<Map<string, string>> {
  const slugs = new Map<string, string>();
  if (itemNames.length === 0) return slugs;
  const lm = isPTU ? "ptu_loot_map" : "loot_map";
  const result = await db
    .prepare(
      `SELECT lm.name, lm.manufacturer_name
       FROM ${lm} lm
       WHERE lm.name IN (SELECT value FROM json_each(?))
         AND lm.name NOT IN (${SET_PLACEHOLDER_NAMES})
         AND lm.category IN ('armour', 'helmet', 'undersuit')`,
    )
    .bind(JSON.stringify(itemNames))
    .all<{ name: string; manufacturer_name: string | null }>();
  for (const row of result.results) {
    const setName = extractSetName(row.name, row.manufacturer_name);
    if (setName) slugs.set(row.name, makeSetSlug(setName));
  }
  return slugs;
}

/**
 * Active contracts whose reward items include any of the given loot item
 * names (an armour set's pieces). Rewards are read from reward_text via
 * parseRewardItemNames — the contracts table carries no reward item ids.
 */
export async function getContractsAwardingItems(
  db: D1Database,
  itemNames: string[],
  isPTU = false,
): Promise<{ id: number; title: string; giver_slug: string }[]> {
  if (itemNames.length === 0) return [];
  const contracts = isPTU ? "ptu_contracts" : "contracts";
  const wanted = new Set(itemNames);
  const result = await db
    .prepare(
      `SELECT id, title, giver_slug, reward_text FROM ${contracts}
       WHERE is_active = 1 AND reward_text IS NOT NULL
       ORDER BY giver_slug, sequence_num, id`,
    )
    .all<{ id: number; title: string; giver_slug: string; reward_text: string }>();
  return result.results
    .filter((c) => parseRewardItemNames(c.reward_text).some((n) => wanted.has(n)))
    .map(({ id, title, giver_slug }) => ({ id, title, giver_slug }));
}

// ============================================================
// App Settings Operations
// ============================================================

export async function getAppSetting(db: D1Database, key: string): Promise<string | null> {
  const row = await db
    .prepare("SELECT value FROM app_settings WHERE key = ?")
    .bind(key)
    .first<{ value: string }>();
  return row?.value ?? null;
}

export async function setAppSetting(db: D1Database, key: string, value: string): Promise<void> {
  await db
    .prepare("INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value")
    .bind(key, value)
    .run();
}

// ============================================================
// Pre-load Functions (bulk-load lookup tables into Maps)
// ============================================================

export interface VehicleRow {
  id: number;
  slug: string;
  name: string;
}

export async function loadVehicleMaps(
  db: D1Database,
): Promise<{
  bySlug: Map<string, number>;
  byNameLower: Map<string, number>;
  allRows: VehicleRow[];
}> {
  const result = await db.prepare("SELECT id, slug, name FROM vehicles WHERE is_paint_variant = 0").all();
  const bySlug = new Map<string, number>();
  const byNameLower = new Map<string, number>();
  const allRows: VehicleRow[] = [];
  for (const row of result.results) {
    const r = row as unknown as VehicleRow;
    bySlug.set(r.slug, r.id);
    byNameLower.set(r.name.toLowerCase(), r.id);
    allRows.push(r);
  }
  return { bySlug, byNameLower, allRows };
}

// ============================================================
// Statement Builders (return D1PreparedStatement for batching)
// ============================================================

export function buildUpdateVehicleImagesStatement(
  db: D1Database,
  slug: string,
  imageURL: string,
  small: string,
  medium: string,
  large: string,
): D1PreparedStatement[] {
  // Only update vehicles.image_url* if this vehicle has no CF Images ID yet.
  // CF delivery URLs are authoritative — RSI sync must not overwrite them.
  return [
    db
      .prepare(
        `UPDATE vehicles SET
          image_url = ?, image_url_small = ?, image_url_medium = ?, image_url_large = ?,
          updated_at = datetime('now')
        WHERE slug = ?
          AND NOT EXISTS (
            SELECT 1 FROM vehicle_images
            WHERE vehicle_id = vehicles.id AND cf_images_id IS NOT NULL
          )`,
      )
      .bind(imageURL, small, medium, large, slug),
  ];
}

// ============================================================
// Batched Write Functions
// ============================================================

export async function setPaintVehiclesBatch(
  db: D1Database,
  paintID: number,
  vehicleIDs: number[],
): Promise<void> {
  const stmts: D1PreparedStatement[] = [
    db.prepare("DELETE FROM paint_vehicles WHERE paint_id = ?").bind(paintID),
  ];
  for (const vid of vehicleIDs) {
    stmts.push(
      db
        .prepare("INSERT OR IGNORE INTO paint_vehicles (paint_id, vehicle_id) VALUES (?, ?)")
        .bind(paintID, vid),
    );
  }
  await db.batch(stmts);
}

export async function syncVehicleLoanersBatch(
  db: D1Database,
  vehicleID: number,
  loanerSlugs: string[],
): Promise<void> {
  const stmts: D1PreparedStatement[] = [
    db.prepare("DELETE FROM vehicle_loaners WHERE vehicle_id = ?").bind(vehicleID),
  ];
  for (const slug of loanerSlugs) {
    stmts.push(
      db
        .prepare(
          "INSERT OR IGNORE INTO vehicle_loaners (vehicle_id, loaner_id) SELECT ?, id FROM vehicles WHERE slug = ?",
        )
        .bind(vehicleID, slug),
    );
  }
  await db.batch(stmts);
}

// ============================================================
// Cloudflare Images
// ============================================================

export interface VehicleForCFUpload {
  vehicle_id: number;
  slug: string;
  best_image_url: string;
}

export async function getVehiclesNeedingCFUpload(
  db: D1Database,
  limit: number,
  offset: number,
): Promise<VehicleForCFUpload[]> {
  const result = await db
    .prepare(
      `SELECT v.id as vehicle_id, v.slug, v.image_url as best_image_url
      FROM vehicles v
      JOIN vehicle_images vi ON vi.vehicle_id = v.id
      WHERE vi.cf_images_id IS NULL
        AND v.image_url IS NOT NULL
        AND v.image_url LIKE 'http%'
      ORDER BY v.slug
      LIMIT ? OFFSET ?`,
    )
    .bind(limit, offset)
    .all<VehicleForCFUpload>();
  return result.results;
}

// --- Loot by-location aggregation (POI feature) ---

interface LocationAggRow {
  key: string;
  itemCount: number;
  r_Common: number;
  r_Uncommon: number;
  r_Rare: number;
  r_Epic: number;
  r_Legendary: number;
}

interface LocationSummary {
  key: string;
  name?: string;
  itemCount: number;
  rarities: Record<string, number>;
}

interface LootLocationSummaryResult {
  containers: LocationSummary[];
  shops: LocationSummary[];
  npcs: LocationSummary[];
}

/** Shared loot exclusion filters (applied in WHERE). */
const LOOT_EXCLUSION_FILTER = `lm.name NOT IN ('<= PLACEHOLDER =>')
  AND lm.name NOT LIKE 'EntityClassDefinition.%'
  AND lm.category IS NOT NULL AND lm.category != ''`;


/**
 * Lightweight summary for the POI directory page.
 * Returns location keys + item counts + rarity distributions.
 * Uses indexed loot_item_locations junction table — no JSON parsing.
 *
 * NPC rows are aggregated at the faction level (location_key is per-loadout UUID,
 * not a user-facing identifier); the resulting entry carries faction code as key
 * and faction display name so the "NPC Factions" tab has meaningful labels.
 */
export async function getLootLocationSummary(db: D1Database, isPTU = false): Promise<LootLocationSummaryResult> {
  const lm = isPTU ? "ptu_loot_map" : "loot_map";
  const lil = isPTU ? "ptu_loot_item_locations" : "loot_item_locations";
  const nl = isPTU ? "ptu_npc_loadouts" : "npc_loadouts";

  const rarityAgg = `
    SUM(CASE WHEN COALESCE(lm.rarity, 'Common') = 'Common' THEN 1 ELSE 0 END) as r_Common,
    SUM(CASE WHEN lm.rarity = 'Uncommon' THEN 1 ELSE 0 END) as r_Uncommon,
    SUM(CASE WHEN lm.rarity = 'Rare' THEN 1 ELSE 0 END) as r_Rare,
    SUM(CASE WHEN lm.rarity = 'Epic' THEN 1 ELSE 0 END) as r_Epic,
    SUM(CASE WHEN lm.rarity = 'Legendary' THEN 1 ELSE 0 END) as r_Legendary`;

  // Containers + shops: group by location_key (stable friendly identifier).
  const containerShopSql = `SELECT lil.source_type, lil.location_key as key, NULL as name,
      COUNT(DISTINCT lil.loot_map_id) as itemCount,${rarityAgg}
    FROM ${lil} lil
    JOIN ${lm} lm ON lm.id = lil.loot_map_id
    WHERE lil.location_key != ''
      AND lil.source_type IN ('container', 'shop')
      AND ${LOOT_EXCLUSION_FILTER}
    GROUP BY lil.source_type, lil.location_key`;

  // NPCs: collapse per-loadout UUIDs up to their parent faction so the POI
  // directory shows "Nine Tails / Outlaws / Advocacy" instead of 2,668 UUIDs.
  // Loadouts without a resolvable faction bucket as 'unknown'.
  // npc_factions is NOT in VERSIONED_TABLES (factions reference data is shared
  // across channels), so it stays unprefixed.
  const npcFactionSql = `SELECT 'npc' as source_type,
      COALESCE(nf.code, 'unknown') as key,
      COALESCE(nf.name, 'Unknown') as name,
      COUNT(DISTINCT lil.loot_map_id) as itemCount,${rarityAgg}
    FROM ${lil} lil
    JOIN ${lm} lm ON lm.id = lil.loot_map_id
    LEFT JOIN ${nl} nl ON nl.uuid = lil.location_key
    LEFT JOIN npc_factions nf ON nf.id = nl.faction_id
    WHERE lil.location_key != ''
      AND lil.source_type = 'npc'
      AND ${LOOT_EXCLUSION_FILTER}
    GROUP BY COALESCE(nf.code, 'unknown'), COALESCE(nf.name, 'Unknown')`;

  const [containerShopResult, npcResult] = await Promise.all([
    db.prepare(containerShopSql).all<LocationAggRow & { source_type: string; name: string | null }>(),
    db.prepare(npcFactionSql).all<LocationAggRow & { source_type: string; name: string | null }>(),
  ]);

  function toSummaries(rows: (LocationAggRow & { source_type: string; name: string | null })[]): LocationSummary[] {
    return rows.map((r) => {
      const rarities: Record<string, number> = {};
      if (r.r_Common) rarities.Common = r.r_Common;
      if (r.r_Uncommon) rarities.Uncommon = r.r_Uncommon;
      if (r.r_Rare) rarities.Rare = r.r_Rare;
      if (r.r_Epic) rarities.Epic = r.r_Epic;
      if (r.r_Legendary) rarities.Legendary = r.r_Legendary;
      return { key: r.key, name: r.name ?? undefined, itemCount: r.itemCount, rarities };
    });
  }

  const containers = containerShopResult.results.filter((r) => r.source_type === 'container');
  const shops = containerShopResult.results.filter((r) => r.source_type === 'shop');
  const npcs = npcResult.results;

  return {
    containers: toSummaries(containers),
    shops: toSummaries(shops),
    npcs: toSummaries(npcs),
  };
}

/**
 * Full item list for a single location (POI detail page).
 * Direct indexed lookup on loot_item_locations junction table.
 */
interface LocationItem {
  uuid: string;
  name: string;
  type: string | null;
  sub_type: string | null;
  rarity: string | null;
  category: string;
  perContainer?: number;
  containerType?: string;
  buyPrice?: number;
  sellPrice?: number;
  probability?: number;
  slot?: string;
  render: RenderRef | null;
  render_variants_kind: string | null;
  render_item_key: string | null;
  render_variant: string | null;
}

/** The render columns `lootRenderJoin` adds to a location's item rows. */
interface LocationRenderRow extends RenderCols {
  render_variants_kind: string | null;
  render_item_key: string | null;
  render_variant: string | null;
}

/** The render fields of a location item, from its row. */
function locationRender(row: LocationRenderRow) {
  return {
    render: toRenderRef(row),
    render_variants_kind: row.render_variants_kind,
    render_item_key: row.render_item_key,
    render_variant: row.render_variant,
  };
}

interface LocationDetailResult {
  items: LocationItem[];
}

export async function getLootLocationDetail(
  db: D1Database,
  locType: "container" | "shop" | "npc" | "contract",
  slug: string,
  isPTU = false,
): Promise<LocationDetailResult> {
  // Shops use the three-layer model (shops → terminals → terminal_inventory)
  // rather than loot_item_locations, matching the loot detail enrichment pattern
  if (locType === "shop") {
    return getShopLocationDetail(db, slug, isPTU);
  }

  const lm = isPTU ? "ptu_loot_map" : "loot_map";
  const lil = isPTU ? "ptu_loot_item_locations" : "loot_item_locations";

  const sourceType = locType; // 'container', 'npc', 'contract' — matches junction table values

  // Source-specific columns from junction table
  const extraCols =
    locType === "container"
      ? ", lil.per_container, lil.container_type"
    : ", lil.probability, lil.slot";

  const sql = `SELECT DISTINCT
      lm.uuid, lm.name, lm.type, lm.sub_type, lm.rarity, lm.category
      ${extraCols},
      ${renderCols("r")}, r.kind AS render_variants_kind, r.item_key AS render_item_key, r.variant AS render_variant
    FROM ${lil} lil
    JOIN ${lm} lm ON lm.id = lil.loot_map_id
    ${lootRenderJoin("r", "lm.class_name")}
    WHERE lil.source_type = ?
      AND lil.location_key = ?
      AND ${LOOT_EXCLUSION_FILTER}
    ORDER BY lm.name`;

  const result = await db.prepare(sql).bind(sourceType, slug).all<LocationRenderRow & {
    uuid: string;
    name: string;
    type: string | null;
    sub_type: string | null;
    rarity: string | null;
    category: string;
    per_container?: number | null;
    container_type?: string | null;
    probability?: number | null;
    slot?: string | null;
  }>();

  const items: LocationItem[] = [];
  const seen = new Set<string>();

  for (const row of result.results) {
    if (seen.has(row.uuid)) continue;
    seen.add(row.uuid);
    const item: LocationItem = {
      uuid: row.uuid,
      name: row.name,
      type: row.type,
      sub_type: row.sub_type,
      rarity: row.rarity,
      category: row.category,
      ...locationRender(row),
    };
    if (locType === "container") {
      if (row.per_container != null) item.perContainer = row.per_container;
      if (row.container_type != null) item.containerType = row.container_type;
    } else {
      if (row.probability != null) item.probability = row.probability;
      if (row.slot != null) item.slot = row.slot;
    }
    items.push(item);
  }

  return { items };
}

/** Shop POI detail — queries terminal_inventory via the three-layer shop model.
 *  Matches by slug first; falls back to name for shops without slugs. */
async function getShopLocationDetail(
  db: D1Database,
  slug: string,
  isPTU = false,
): Promise<LocationDetailResult> {
  const ti = isPTU ? "ptu_terminal_inventory" : "terminal_inventory";
  const term = isPTU ? "ptu_terminals" : "terminals";
  const shops = isPTU ? "ptu_shops" : "shops";
  const lm = isPTU ? "ptu_loot_map" : "loot_map";

  const sql = `SELECT DISTINCT
      COALESCE(lm.uuid, ti.item_uuid) as uuid,
      COALESCE(lm.name, ti.item_name) as name,
      lm.type, lm.sub_type, lm.rarity, lm.category,
      ${buyPriceSQL("ti")} as buy_price, ${sellPriceSQL("ti")} as sell_price,
      ${renderCols("r")}, r.kind AS render_variants_kind, r.item_key AS render_item_key, r.variant AS render_variant
    FROM ${ti} ti
    JOIN ${term} t ON t.id = ti.terminal_id
    JOIN ${shops} s ON s.id = t.shop_id
    LEFT JOIN ${lm} lm ON lm.uuid = ti.item_uuid
    ${lootRenderJoin("r", "lm.class_name")}
    WHERE (s.slug = ? OR s.name = ?)
      AND ${pricedSQL("ti")}
    ORDER BY COALESCE(lm.name, ti.item_name)`;

  const result = await db.prepare(sql).bind(slug, slug).all<LocationRenderRow & {
    uuid: string;
    name: string;
    type: string | null;
    sub_type: string | null;
    rarity: string | null;
    category: string | null;
    buy_price: number | null;
    sell_price: number | null;
  }>();

  const items: LocationItem[] = [];
  const seen = new Set<string>();

  for (const row of result.results) {
    if (seen.has(row.uuid)) continue;
    seen.add(row.uuid);
    items.push({
      uuid: row.uuid,
      name: row.name,
      type: row.type,
      sub_type: row.sub_type,
      rarity: row.rarity,
      category: row.category || "unknown",
      buyPrice: row.buy_price ?? undefined,
      sellPrice: row.sell_price ?? undefined,
      ...locationRender(row),
    });
  }

  return { items };
}

export async function setVehicleCFImagesID(
  db: D1Database,
  vehicleId: number,
  cfImagesId: string,
  accountHash: string,
): Promise<void> {
  const base = `https://imagedelivery.net/${accountHash}/${cfImagesId}`;
  await db.batch([
    db
      .prepare(
        `UPDATE vehicle_images SET cf_images_id = ?, updated_at = datetime('now')
        WHERE vehicle_id = ?`,
      )
      .bind(cfImagesId, vehicleId),
    db
      .prepare(
        `UPDATE vehicles SET
          image_url        = ?,
          image_url_small  = ?,
          image_url_medium = ?,
          image_url_large  = ?,
          updated_at       = datetime('now')
        WHERE id = ?`,
      )
      .bind(
        `${base}/medium`,
        `${base}/thumb`,
        `${base}/medium`,
        `${base}/large`,
        vehicleId,
      ),
  ]);
}

// ── Salvageable Ships ─────────────────────────────────────────────────

/**
 * Get salvage variants for a specific ship by slug.
 * Returns the derelict/boarded variants and what components the base ship has.
 */
export async function getSalvageForShip(
  db: D1Database,
  slug: string,
): Promise<Record<string, unknown> | null> {
  const { results: variants } = await db
    .prepare(
      `SELECT ss.id, ss.entity_name, ss.variant_type
       FROM salvageable_ships ss
       JOIN vehicles v ON v.id = ss.base_vehicle_id
       WHERE v.slug = ?
       ORDER BY ss.variant_type`,
    )
    .bind(slug)
    .all();

  if (!variants || variants.length === 0) return null;

  return { variants };
}

/**
 * List all salvageable ships grouped by base vehicle.
 */
export async function listChangelogEntries(
  db: D1Database,
): Promise<Record<string, unknown>[]> {
  const { results } = await db
    .prepare(
      `SELECT id, version, entry_date, title, description, category
       FROM changelog_entries
       WHERE is_published = 1
       ORDER BY entry_date DESC, id DESC`,
    )
    .all();
  return results;
}

export async function listSalvageableShips(
  db: D1Database,
): Promise<Record<string, unknown>[]> {
  const { results } = await db
    .prepare(
      `SELECT
         v.slug, v.name, v.class_name,
         v.image_url_small,
         m.name as manufacturer_name, m.code as manufacturer_code,
         COUNT(ss.id) as variant_count,
         GROUP_CONCAT(DISTINCT ss.variant_type) as variant_types,
         ${renderCols("r")}
       FROM salvageable_ships ss
       JOIN vehicles v ON v.id = ss.base_vehicle_id
       LEFT JOIN manufacturers m ON m.id = v.manufacturer_id
       ${renderJoin("r", "v.class_name")}
       WHERE ss.base_vehicle_id IS NOT NULL
       GROUP BY v.id
       ORDER BY v.name`,
    )
    .all<RenderCols & Record<string, unknown>>();

  return results.map(withRender);
}

// ============================================================================
// POI detail — single endpoint aggregating shops / loot / missions / NPCs
// ============================================================================
//
// Powers /api/gamedata/poi/:slug. Each section is wrapped in an envelope so a
// slow / failing subquery degrades its section (`partial: true`) rather than
// the whole page. See plan at /home/gavin/.claude/plans/curious-popping-toucan.md.

interface POISectionEnvelope<T> {
  data: T[];
  count: number;
  partial: boolean;
  note?: string;
}

export interface POILocation {
  slug: string;
  canonical_slug: string;
  name: string;
  type: string;
  hierarchy: Array<{ slug: string; name: string }>;
  description: string | null;
}

export interface POIShopSummary {
  id: number;
  slug: string;
  name: string;
  shop_type: string | null;
  item_count: number;
  min_price: number | null;
  max_price: number | null;
  has_uex_data: boolean;
}

export interface POILootPool {
  loot_table: string;
  container_type: string | null;
  rolls: number;
  items: Array<{
    uuid: string;
    name: string;
    category: string | null;
    rarity: string | null;
    per_roll: number;
    per_container_odds: number;
    render: RenderRef | null;
    render_variants_kind: string | null;
    render_item_key: string | null;
    render_variant: string | null;
  }>;
}

export interface POIMissionSummary {
  id: number;
  title: string;
  giver_name: string | null;
  category: string | null;
  reward_amount: number | null;
  is_dynamic_reward: number;
  likely: boolean; // true when matched via `locality` fallback, false when `location_ref` hit
}

export interface POISibling {
  id: number;
  slug: string;
  name: string;
  location_type: string;
  has_activity: boolean;
}

export interface POIDetail {
  location: POILocation;
  shops: POISectionEnvelope<POIShopSummary>;
  loot_pools: POISectionEnvelope<POILootPool>;
  missions: POISectionEnvelope<POIMissionSummary>;
  npc_factions: POISectionEnvelope<{ id: number; name: string; loadout_count: number }>;
  siblings: POISectionEnvelope<POISibling> & { truncated: boolean };
}

/**
 * Look up a location row by canonical slug. Returns null when the slug
 * doesn't resolve — caller should 404.
 */
type POILocationRow = {
  id: number;
  uuid: string;
  slug: string;
  name: string;
  location_type: string;
  parent_uuid: string | null;
  description: string | null;
};

async function getPOILocationRow(
  db: D1Database,
  canonicalSlug: string,
  isPTU = false,
): Promise<POILocationRow | null> {
  const sml = isPTU ? "ptu_star_map_locations" : "star_map_locations";
  return (await db
    .prepare(
      `SELECT id, uuid, slug, name, location_type, parent_uuid, description
       FROM ${sml}
       WHERE slug = ?
       LIMIT 1`,
    )
    .bind(canonicalSlug)
    .first()) as POILocationRow | null;
}

/**
 * Smart slug resolution for /poi/:slug. Handles:
 *  - exact match (canonical slug)
 *  - case-insensitive match (user typed `/poi/Orison` vs `orison`)
 *  - normalized match (strip non-alphanumeric → match against stripped slug
 *    or stripped name). Closes F118: users typing `/poi/rock-cracker`
 *    resolve to the canonical star_map_locations.slug even when it's
 *    fully-qualified (`asteroidclusterbase-nyx-rockcracker`).
 *
 * Does NOT handle loot-container slugs that aren't real locations (like
 * `Kaboos`, `Loot_HighTech`) — those are loot archetype names, not POIs.
 * For those, the caller (LOCATION_SLUG_MAP) keeps the manual mapping.
 */
async function resolvePOILocationFuzzy(
  db: D1Database,
  inputSlug: string,
  isPTU = false,
): Promise<POILocationRow | null> {
  const sml = isPTU ? "ptu_star_map_locations" : "star_map_locations";
  // 1. exact
  let row = await getPOILocationRow(db, inputSlug, isPTU);
  if (row) return row;

  // 2. case-insensitive exact
  const lower = inputSlug.toLowerCase();
  row = (await db
    .prepare(
      `SELECT id, uuid, slug, name, location_type, parent_uuid, description
       FROM ${sml}
       WHERE LOWER(slug) = ?
       LIMIT 1`,
    )
    .bind(lower)
    .first()) as POILocationRow | null;
  if (row) return row;

  // 3. normalized match — strip non-alphanumeric, lowercase. Compares
  //    against both the stripped slug and the stripped name, so
  //    "rock-cracker" matches the location whose name is "Rock Cracker"
  //    or whose slug is "asteroidclusterbase-nyx-rockcracker". The name
  //    loses its punctuation too, so "bullock-s-reach" matches "Bullock's
  //    Reach" and "arc-l1-wide-forest-station" "ARC-L1 Wide Forest Station".
  const normalized = inputSlug.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!normalized) return null;

  row = (await db
    .prepare(
      `SELECT id, uuid, slug, name, location_type, parent_uuid, description
       FROM ${sml}
       WHERE LOWER(REPLACE(REPLACE(slug, '-', ''), '_', '')) = ?
          OR LOWER(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
               name, ' ', ''), '''', ''), '-', ''), '&', ''), '(', ''), ')', ''), '.', ''), '"', '')) = ?
       ORDER BY LENGTH(slug) ASC
       LIMIT 1`,
    )
    .bind(normalized, normalized)
    .first()) as POILocationRow | null;
  if (row) return row;

  // 4. suffix match for fully-qualified slugs — "rockcracker" should match
  //    "asteroidclusterbase-nyx-rockcracker". Bounded with LIKE and shortest-
  //    first to prefer the canonical (least-qualified) entry when many share
  //    the same suffix.
  row = (await db
    .prepare(
      `SELECT id, uuid, slug, name, location_type, parent_uuid, description
       FROM ${sml}
       WHERE LOWER(REPLACE(REPLACE(slug, '-', ''), '_', '')) LIKE ?
       ORDER BY LENGTH(slug) ASC
       LIMIT 1`,
    )
    .bind(`%${normalized}`)
    .first()) as POILocationRow | null;
  return row;
}

/**
 * Walk up the parent chain to build a breadcrumb (deepest-first).
 * Caps at 6 levels to guard against cycles.
 */
async function getPOIHierarchy(
  db: D1Database,
  startUuid: string | null,
  isPTU = false,
): Promise<Array<{ slug: string; name: string }>> {
  const sml = isPTU ? "ptu_star_map_locations" : "star_map_locations";
  const chain: Array<{ slug: string; name: string }> = [];
  let cursor = startUuid;
  for (let i = 0; i < 6 && cursor; i++) {
    const row = (await db
      .prepare(
        `SELECT slug, name, parent_uuid FROM ${sml} WHERE uuid = ?`,
      )
      .bind(cursor)
      .first()) as { slug: string; name: string; parent_uuid: string | null } | null;
    if (!row) break;
    chain.push({ slug: row.slug, name: row.name });
    cursor = row.parent_uuid;
  }
  return chain;
}

/**
 * Real shops at this location. Joins `shops` by `location_label = location.name`
 * (the path that recovers the 40 real Orison shops vs the 4 admin/container
 * routing rows the shop_locations junction returns). Enriches with UEX
 * inventory counts + price range.
 */
async function getPOIShops(
  db: D1Database,
  locationName: string,
  isPTU = false,
): Promise<POIShopSummary[]> {
  const t = (n: string) => (isPTU ? `ptu_${n}` : n);
  const { results } = await db
    .prepare(
      `SELECT s.id, s.slug, s.name, s.shop_type,
         (
           SELECT COUNT(DISTINCT ti.item_uuid)
           FROM ${t("terminal_inventory")} ti
           JOIN ${t("terminals")} t ON t.id = ti.terminal_id
           WHERE t.shop_id = s.id
             AND ${pricedSQL("ti")}
         ) AS item_count,
         (
           SELECT MIN(${buyPriceSQL("ti")})
           FROM ${t("terminal_inventory")} ti
           JOIN ${t("terminals")} t ON t.id = ti.terminal_id
           WHERE t.shop_id = s.id
             AND ${buyablePricedSQL("ti")}
         ) AS min_price,
         (
           SELECT MAX(${buyPriceSQL("ti")})
           FROM ${t("terminal_inventory")} ti
           JOIN ${t("terminals")} t ON t.id = ti.terminal_id
           WHERE t.shop_id = s.id
             AND ${buyablePricedSQL("ti")}
         ) AS max_price
       FROM ${t("shops")} s
       WHERE s.location_label = ?
         AND COALESCE(s.shop_type, '') != 'admin'
         AND s.name NOT LIKE 'Stanton%'
         AND s.name NOT LIKE 'OC %'
         AND s.name NOT LIKE 'OOC %'
         AND s.name NOT LIKE 'RR %'
         AND s.name NOT LIKE 'LOC %'
         AND s.name NOT LIKE 'Grim HEX OC%'
         AND s.name NOT LIKE '%NONPURCHASABLE%'
       ORDER BY (item_count > 0) DESC, s.shop_type, s.name`,
    )
    .bind(locationName)
    .all();

  return (results as any[]).map((r) => ({
    id: r.id,
    slug: r.slug,
    name: r.name,
    shop_type: r.shop_type,
    item_count: r.item_count ?? 0,
    min_price: r.min_price,
    max_price: r.max_price,
    has_uex_data: (r.item_count ?? 0) > 0,
  }));
}

/**
 * Loot pools for container drops at this POI. Keyed by the container-side
 * slug (the `location_key` in loot_item_locations). Grouped by
 * (loot_table, container_type) so multi-container-class POIs show each pool
 * separately.
 */
async function getPOILootPools(
  db: D1Database,
  containerSlug: string,
  isPTU = false,
): Promise<POILootPool[]> {
  const t = (n: string) => (isPTU ? `ptu_${n}` : n);
  // Pool shape first — group by (loot_table, container_type) to get distinct pools
  const { results: poolRows } = await db
    .prepare(
      `SELECT DISTINCT lil.loot_table, lil.container_type,
         COALESCE(lil.rolls, 1) AS rolls
       FROM ${t("loot_item_locations")} lil
       WHERE lil.source_type = 'container'
         AND lil.location_key = ?
         AND lil.loot_table IS NOT NULL`,
    )
    .bind(containerSlug)
    .all();

  const pools: POILootPool[] = [];
  for (const p of poolRows as any[]) {
    const rolls = p.rolls ?? 1;
    const { results: itemRows } = await db
      .prepare(
        `SELECT lm.uuid, lm.name, lm.category, lm.rarity,
           MAX(COALESCE(lil.per_roll, 0)) AS per_roll,
           ${renderCols("r")}, r.kind AS render_variants_kind, r.item_key AS render_item_key, r.variant AS render_variant
         FROM ${t("loot_item_locations")} lil
         JOIN ${t("loot_map")} lm ON lm.id = lil.loot_map_id
         ${lootRenderJoin("r", "lm.class_name")}
         WHERE lil.source_type = 'container'
           AND lil.location_key = ?
           AND lil.loot_table = ?
           AND COALESCE(lil.container_type, '') = COALESCE(?, '')
         GROUP BY lm.uuid, lm.name, lm.category, lm.rarity
         ORDER BY per_roll DESC, lm.name ASC`,
      )
      .bind(containerSlug, p.loot_table, p.container_type ?? null)
      .all();

    pools.push({
      loot_table: p.loot_table,
      container_type: p.container_type ?? null,
      rolls,
      items: (itemRows as any[]).map((i) => {
        const per = i.per_roll ?? 0;
        // Probability that at least one roll returns this item
        const perContainer = 1 - Math.pow(1 - per, rolls);
        return {
          uuid: i.uuid,
          name: i.name,
          category: i.category,
          rarity: i.rarity,
          per_roll: per,
          per_container_odds: perContainer,
          ...locationRender(i),
        };
      }),
    });
  }

  return pools;
}

/**
 * Missions that send the player to this POI. Primary match: `location_ref`
 * equals `starmapobject.<slug>` or the slug itself (locality keys like
 * "stanton2_l5"). Fallback match: `locality` equals the location name,
 * tagged `likely: true` so the UI can distinguish.
 */
async function getPOIMissions(
  db: D1Database,
  canonicalSlug: string,
  locationName: string,
  isPTU = false,
): Promise<POIMissionSummary[]> {
  const m_ = isPTU ? "ptu_missions" : "missions";
  // Convert "stanton2-orison" form to possible location_ref values CIG emits.
  // Patterns seen in staging: `starmapobject.stanton2`, `stanton2_l5`, etc.
  // Also try without the `starmapobject.` prefix.
  const refVariants = [
    canonicalSlug,
    `starmapobject.${canonicalSlug.replace(/^starmapobject\./, "")}`,
    canonicalSlug.replace(/-/g, "_"),
    canonicalSlug.replace(/-/g, "_").replace(/^starmapobject\./, ""),
  ];

  const placeholders = refVariants.map(() => "?").join(",");
  const { results: primary } = await db
    .prepare(
      `SELECT m.id,
         COALESCE(m.title, m.name) AS title,
         m.mission_giver AS giver_name,
         COALESCE(m.category, m.mission_type) AS category,
         CASE WHEN m.is_dynamic_reward = 1 THEN NULL
              ELSE COALESCE(NULLIF(m.reward_amount, 0), m.reward_min, 0)
         END AS reward_amount,
         COALESCE(m.is_dynamic_reward, 0) AS is_dynamic_reward,
         0 AS likely
       FROM ${m_} m
       WHERE m.location_ref IN (${placeholders})
         AND COALESCE(m.not_for_release, 0) = 0
       ORDER BY reward_amount DESC
       LIMIT 100`,
    )
    .bind(...refVariants)
    .all();

  // Fallback: only rows NOT already matched by location_ref
  const primaryIds = new Set((primary as any[]).map((m) => m.id));
  const { results: fallback } = await db
    .prepare(
      `SELECT m.id,
         COALESCE(m.title, m.name) AS title,
         m.mission_giver AS giver_name,
         COALESCE(m.category, m.mission_type) AS category,
         CASE WHEN m.is_dynamic_reward = 1 THEN NULL
              ELSE COALESCE(NULLIF(m.reward_amount, 0), m.reward_min, 0)
         END AS reward_amount,
         COALESCE(m.is_dynamic_reward, 0) AS is_dynamic_reward,
         1 AS likely
       FROM ${m_} m
       WHERE m.locality = ?
         AND m.location_ref IS NULL
         AND COALESCE(m.not_for_release, 0) = 0
       ORDER BY reward_amount DESC
       LIMIT 100`,
    )
    .bind(locationName)
    .all();

  const out: POIMissionSummary[] = [];
  for (const m of primary as any[]) {
    out.push({
      id: m.id,
      title: m.title,
      giver_name: m.giver_name,
      category: m.category,
      reward_amount: m.reward_amount,
      is_dynamic_reward: m.is_dynamic_reward,
      likely: false,
    });
  }
  for (const m of fallback as any[]) {
    if (!primaryIds.has(m.id)) {
      out.push({
        id: m.id,
        title: m.title,
        giver_name: m.giver_name,
        category: m.category,
        reward_amount: m.reward_amount,
        is_dynamic_reward: m.is_dynamic_reward,
        likely: true,
      });
    }
  }
  return out;
}

/**
 * Sibling POIs under the same parent. Capped at 12, sorted with
 * shop-having rows first so the list is always useful.
 */
/**
 * Full list of children under a given parent POI (uncapped). Powers
 * `/poi/at/:parentSlug`. Filters the same container-parent / routing
 * rows as getPOISiblings.
 */
export async function getPOIChildren(
  db: D1Database,
  parentSlug: string,
  isPTU = false,
): Promise<{
  parent: { slug: string; name: string } | null;
  children: POISibling[];
} | null> {
  const sml = isPTU ? "ptu_star_map_locations" : "star_map_locations";
  const sh = isPTU ? "ptu_shops" : "shops";
  const parent = (await db
    .prepare(`SELECT id, uuid, slug, name FROM ${sml} WHERE slug = ? LIMIT 1`)
    .bind(parentSlug)
    .first()) as { id: number; uuid: string; slug: string; name: string } | null;
  if (!parent) return null;

  const { results } = await db
    .prepare(
      `SELECT MIN(sml.id) AS id, sml.slug, sml.name, sml.location_type,
         EXISTS(
           SELECT 1 FROM ${sh} s WHERE s.location_label = sml.name LIMIT 1
         ) AS has_activity
       FROM ${sml} sml
       WHERE sml.parent_uuid = ?
         AND sml.slug NOT LIKE '%-clusterparent%'
         AND sml.slug NOT LIKE '%_clusterparent%'
         AND sml.name NOT LIKE '%Clusterparent'
       GROUP BY sml.name
       ORDER BY has_activity DESC, sml.name ASC`,
    )
    .bind(parent.uuid)
    .all();

  return {
    parent: { slug: parent.slug, name: parent.name },
    children: (results as any[]).map((r) => ({
      id: r.id,
      slug: r.slug,
      name: r.name,
      location_type: r.location_type ?? "unknown",
      has_activity: !!r.has_activity,
    })),
  };
}

async function getPOISiblings(
  db: D1Database,
  parentUuid: string | null,
  selfId: number,
  isPTU = false,
): Promise<{ siblings: POISibling[]; truncated: boolean }> {
  if (!parentUuid) {
    return { siblings: [], truncated: false };
  }
  const sml = isPTU ? "ptu_star_map_locations" : "star_map_locations";
  const sh = isPTU ? "ptu_shops" : "shops";
  // F407: dedupe by name (CIG emits duplicate "Prospect Point" rows for
  // different zone variants) and filter out `*-clusterparent` internal
  // routing rows — they're hierarchy nodes, not player-visitable POIs.
  const { results } = await db
    .prepare(
      `SELECT MIN(sml.id) AS id, sml.slug, sml.name, sml.location_type,
         EXISTS(
           SELECT 1 FROM ${sh} s WHERE s.location_label = sml.name LIMIT 1
         ) AS has_activity
       FROM ${sml} sml
       WHERE sml.parent_uuid = ?
         AND sml.id != ?
         AND sml.slug NOT LIKE '%-clusterparent%'
         AND sml.slug NOT LIKE '%_clusterparent%'
         AND sml.name NOT LIKE '%Clusterparent'
       GROUP BY sml.name
       ORDER BY has_activity DESC, sml.name ASC
       LIMIT 13`,
    )
    .bind(parentUuid, selfId)
    .all();

  const rows = results as any[];
  const truncated = rows.length > 12;
  return {
    siblings: rows.slice(0, 12).map((r) => ({
      id: r.id,
      slug: r.slug,
      name: r.name,
      location_type: r.location_type ?? "unknown",
      has_activity: !!r.has_activity,
    })),
    truncated,
  };
}

/**
 * Orchestrator — runs the six subqueries and packages them into per-section
 * envelopes. Caller (route handler) decides between 404 (null location) and
 * rendering the empty-state shell (location + empty section arrays).
 */
export async function getPOIDetail(
  db: D1Database,
  inputSlug: string,
  resolved: { canonical: string; container: string | null },
  isPTU = false,
): Promise<POIDetail | null> {
  // 1. Resolve the location row. Try canonical → input → fuzzy (F118):
  //    case-insensitive, non-alphanum-stripped, and suffix-match against
  //    fully-qualified slugs so "rock-cracker" resolves to the canonical
  //    "asteroidclusterbase-nyx-rockcracker" entry.
  let row = await getPOILocationRow(db, resolved.canonical, isPTU);
  if (!row && resolved.canonical !== inputSlug) {
    row = await getPOILocationRow(db, inputSlug, isPTU);
  }
  if (!row) {
    row = await resolvePOILocationFuzzy(db, inputSlug, isPTU);
  }
  if (!row) return null;

  // 2. Kick off subqueries in parallel. Each catches its own errors and
  //    reports `partial: true` rather than failing the whole page.
  const containerSlugForLoot = resolved.container ?? inputSlug;

  const [hierarchyR, shopsR, lootR, missionsR, siblingsR] = await Promise.all([
    getPOIHierarchy(db, row.parent_uuid, isPTU).catch(() => [] as Array<{ slug: string; name: string }>),
    getPOIShops(db, row.name, isPTU).catch(() => null),
    getPOILootPools(db, containerSlugForLoot, isPTU).catch(() => null),
    getPOIMissions(db, row.slug, row.name, isPTU).catch(() => null),
    getPOISiblings(db, row.parent_uuid, row.id, isPTU).catch(() => null),
  ]);

  const shops: POISectionEnvelope<POIShopSummary> = shopsR
    ? { data: shopsR, count: shopsR.length, partial: false }
    : { data: [], count: 0, partial: true, note: "Shop enrichment unavailable — retry shortly" };

  const lootPools: POISectionEnvelope<POILootPool> = lootR
    ? { data: lootR, count: lootR.length, partial: false }
    : { data: [], count: 0, partial: true, note: "Loot pool unavailable — retry shortly" };

  const missions: POISectionEnvelope<POIMissionSummary> = missionsR
    ? { data: missionsR, count: missionsR.length, partial: false }
    : { data: [], count: 0, partial: true, note: "Mission data unavailable — retry shortly" };

  // NPC faction section is stubbed — current data has no reliable POI→NPC
  // mapping (spawn_locations is descriptive text, not POI slugs). Render as
  // partial with an explicit note until the ingest pipeline adds indexable
  // spawn coordinates. Tracked as a follow-up.
  const npcFactions: POISectionEnvelope<{ id: number; name: string; loadout_count: number }> = {
    data: [],
    count: 0,
    partial: true,
    note: "NPC spawn data not yet indexed by POI",
  };

  const sibs = siblingsR ?? { siblings: [], truncated: false };

  return {
    location: {
      slug: inputSlug,
      canonical_slug: row.slug,
      name: row.name,
      type: row.location_type ?? "unknown",
      hierarchy: hierarchyR,
      description: row.description,
    },
    shops,
    loot_pools: lootPools,
    missions,
    npc_factions: npcFactions,
    siblings: {
      data: sibs.siblings,
      count: sibs.siblings.length,
      partial: !siblingsR,
      truncated: sibs.truncated,
    },
  };
}

// ============================================================
// AI Chat — saved "Chat about my fleet" conversations (migration 0258)
// ============================================================

export interface ChatRow {
  id: number;
  provider: string;
  model: string;
  title: string;
  created_at: string;
  updated_at: string;
}

/** A chat with the accounts it covers (migration 0288); NULL = all accounts. */
export interface ChatDetailRow extends ChatRow {
  account_ids_json: string | null;
}

export interface ChatMessageRow {
  id: number;
  role: string;
  content: string;
  created_at: string;
}

export async function createChat(
  db: D1Database,
  opts: { userId: string; provider: string; model: string; title: string; accountIdsJson?: string | null },
): Promise<number> {
  const r = await db
    .prepare("INSERT INTO ai_chats (user_id, provider, model, title, account_ids_json) VALUES (?, ?, ?, ?, ?)")
    .bind(opts.userId, opts.provider, opts.model, opts.title, opts.accountIdsJson ?? null)
    .run();
  return r.meta.last_row_id as number;
}

/** Replace the accounts a chat covers (owner-scoped). NULL means all accounts. */
export async function setChatAccounts(
  db: D1Database,
  userId: string,
  chatId: number,
  accountIdsJson: string | null,
): Promise<void> {
  await db
    .prepare("UPDATE ai_chats SET account_ids_json = ? WHERE id = ? AND user_id = ?")
    .bind(accountIdsJson, chatId, userId)
    .run();
}

export async function addChatMessage(
  db: D1Database,
  opts: { chatId: number; role: string; content: string },
): Promise<void> {
  // Bump the parent chat's updated_at so listChats orders by recent activity.
  await db.batch([
    db
      .prepare("INSERT INTO ai_chat_messages (chat_id, role, content) VALUES (?, ?, ?)")
      .bind(opts.chatId, opts.role, opts.content),
    db.prepare("UPDATE ai_chats SET updated_at = datetime('now') WHERE id = ?").bind(opts.chatId),
  ]);
}

export async function listChats(db: D1Database, userId: string): Promise<ChatRow[]> {
  const r = await db
    .prepare(
      "SELECT id, provider, model, title, created_at, updated_at FROM ai_chats WHERE user_id = ? ORDER BY updated_at DESC",
    )
    .bind(userId)
    .all();
  return r.results as unknown as ChatRow[];
}

export async function getChat(
  db: D1Database,
  userId: string,
  chatId: number,
): Promise<{ chat: ChatDetailRow; messages: ChatMessageRow[] } | null> {
  const chat = await db
    .prepare(
      "SELECT id, provider, model, title, created_at, updated_at, account_ids_json FROM ai_chats WHERE id = ? AND user_id = ?",
    )
    .bind(chatId, userId)
    .first<ChatDetailRow>();
  if (!chat) return null;
  const msgs = await db
    .prepare("SELECT id, role, content, created_at FROM ai_chat_messages WHERE chat_id = ? ORDER BY id")
    .bind(chatId)
    .all();
  return { chat, messages: msgs.results as unknown as ChatMessageRow[] };
}

export async function deleteChat(db: D1Database, userId: string, chatId: number): Promise<void> {
  // Owner-scoped. ai_chat_messages rows cascade via FK.
  await db.prepare("DELETE FROM ai_chats WHERE id = ? AND user_id = ?").bind(chatId, userId).run();
}

// ============================================================
// Effective ship loadout for the Fleet Chat tool (stock + custom + crafted)
// ============================================================

export interface EffectivePort {
  port: string;
  label: string;
  component: string | null;
  size: number | null;
  type: string | null;
  uuid: string | null;
  source: "stock" | "custom" | "crafted";
}

/**
 * The effective loadout of one of the user's fleet ships: each equipped port's
 * component, merging stock defaults (vehicle_ports.equipped_item_uuid) with the
 * user's per-port overrides (user_fleet_loadout). A component is tagged
 * "crafted" when the user has crafted it, else "custom" if it's an override,
 * else "stock". User-scoped — returns null if the fleet entry isn't theirs.
 */
export async function getEffectiveShipLoadout(
  db: D1Database,
  userId: string,
  fleetEntryId: number,
): Promise<{ ship: string; ports: EffectivePort[] } | null> {
  const entry = await db
    .prepare(
      `SELECT uf.vehicle_id, COALESCE(uf.custom_name, v.name) AS ship_name
         FROM user_fleet uf JOIN vehicles v ON v.id = uf.vehicle_id
        WHERE uf.id = ? AND uf.user_id = ?`,
    )
    .bind(fleetEntryId, userId)
    .first<{ vehicle_id: number; ship_name: string }>();
  if (!entry) return null;

  const rows = await db
    .prepare(
      `SELECT vp.name AS port,
              COALESCE(ovc.name, svc.name) AS component,
              COALESCE(ovc.type, svc.type) AS type,
              COALESCE(ovc.size, svc.size) AS size,
              COALESCE(ovc.uuid, svc.uuid) AS component_uuid,
              CASE WHEN ufl.component_id IS NOT NULL THEN 1 ELSE 0 END AS is_custom
         FROM vehicle_ports vp
         LEFT JOIN vehicle_components svc ON svc.uuid = vp.equipped_item_uuid
         LEFT JOIN user_fleet_loadout ufl
                ON ufl.port_id = vp.id AND ufl.user_fleet_id = ? AND ufl.user_id = ?
         LEFT JOIN vehicle_components ovc ON ovc.id = ufl.component_id
        WHERE vp.vehicle_id = ?
          AND (svc.id IS NOT NULL OR ufl.component_id IS NOT NULL)
        ORDER BY vp.id`,
    )
    .bind(fleetEntryId, userId, entry.vehicle_id)
    .all<{
      port: string;
      component: string | null;
      type: string | null;
      size: number | null;
      component_uuid: string | null;
      is_custom: number;
    }>();

  const crafted = await getUserCraftedByLootUuid(db, userId);

  const ports: EffectivePort[] = rows.results.map((r) => ({
    port: r.port,
    label: humanizePortName(r.port),
    component: r.component,
    size: r.size,
    type: r.type,
    uuid: r.component_uuid,
    source: r.component_uuid && crafted[r.component_uuid] ? "crafted" : r.is_custom ? "custom" : "stock",
  }));

  return { ship: entry.ship_name, ports };
}

export interface EntitledLoaner {
  loaner: string;
  granted_by: string;
  rsi_account_id: number;
}

/**
 * Entitled loaner ships derived from owned concept/in-production ships (compact, for chat).
 * One row per (loaner, account). `accountIds` null means every account.
 */
export async function getEntitledLoaners(
  db: D1Database,
  userId: string,
  accountIds: number[] | null,
): Promise<EntitledLoaner[]> {
  const scoped = accountIds !== null;
  const result = await db
    .prepare(
      `SELECT l.name AS loaner, group_concat(DISTINCT owned.name) AS granted_by,
              uf.rsi_account_id AS rsi_account_id
         FROM user_fleet uf
         JOIN vehicles owned ON owned.id = uf.vehicle_id
         JOIN production_statuses ops ON ops.id = owned.production_status_id
         JOIN vehicle_loaners vl ON vl.vehicle_id = owned.id
         JOIN vehicles l ON l.id = vl.loaner_id
        WHERE uf.user_id = ?1 AND uf.is_loaner = 0 AND ops.key != 'flight_ready'
          AND NOT EXISTS (
            SELECT 1 FROM user_fleet x
             WHERE x.user_id = ?1 AND x.vehicle_id = l.id AND x.rsi_account_id IS uf.rsi_account_id
          )
          ${scoped ? "AND uf.rsi_account_id IN (SELECT value FROM json_each(?2))" : ""}
        GROUP BY l.id, uf.rsi_account_id ORDER BY l.name, uf.rsi_account_id`,
    )
    .bind(...(scoped ? [userId, JSON.stringify(accountIds)] : [userId]))
    .all<EntitledLoaner>();
  return result.results;
}

/** Set of user_fleet ids that have at least one custom loadout override. */
export async function getCustomLoadoutFleetIds(db: D1Database, userId: string): Promise<Set<number>> {
  const result = await db
    .prepare("SELECT DISTINCT user_fleet_id FROM user_fleet_loadout WHERE user_id = ?")
    .bind(userId)
    .all<{ user_fleet_id: number }>();
  return new Set(result.results.map((r) => r.user_fleet_id));
}

/** Rename a chat (owner-scoped). Returns true if a row was updated. */
export async function renameChat(db: D1Database, userId: string, chatId: number, title: string): Promise<boolean> {
  const r = await db
    .prepare("UPDATE ai_chats SET title = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?")
    .bind(title, chatId, userId)
    .run();
  return (r.meta.changes ?? 0) > 0;
}

export interface RenderVariant {
  variant: string;
  view: string;
  hash: string;
  width: number;
  height: number;
  name: string | null;
}

/**
 * Every render of one item (all views, stock and variants). A vehicle paint is
 * named from `paints`; a weapon finish from its own FPS record in the default
 * LIVE game version, else from its loot_map row (ship weapons and anything
 * else without an FPS record). Joined on item_key, never kind. Stock first,
 * then by name.
 */
export async function getRendersForItem(db: D1Database, itemKey: string): Promise<RenderVariant[]> {
  const liveVersions = `SELECT id FROM game_versions WHERE channel = 'LIVE' AND is_default = 1`;
  const finishName = (table: string) =>
    `(SELECT t.name FROM ${table} t WHERE t.class_name = r.variant
        AND t.game_version_id IN (${liveVersions}) ORDER BY t.game_version_id DESC LIMIT 1)`;
  const { results } = await db
    .prepare(
      `SELECT r.variant, r.view, r.hash, r.width, r.height,
        CASE WHEN r.variant = '' THEN NULL ELSE COALESCE(
          (SELECT p.name FROM paints p WHERE p.class_name = r.variant ORDER BY p.id LIMIT 1),
          ${finishName("fps_weapons")},
          ${finishName("fps_melee")},
          ${finishName("fps_attachments")},
          (SELECT lm.name FROM loot_map lm WHERE lm.class_name = r.variant LIMIT 1)
        ) END AS name
      FROM item_renders r
      WHERE r.item_key = ?
      ORDER BY (r.variant <> ''), name, r.variant, r.view`,
    )
    .bind(itemKey)
    .all<RenderVariant>();
  return results;
}

/** An item's published 3D model: its manifest (R2 `3d/m/<manifest>.json`) and stock download size. */
export interface ItemModel {
  manifest: string;
  bytesStock: number;
}

/**
 * The 3D model of one item, or null when none is published. item_models is
 * unique on (kind, item_key), so unlike getRendersForItem this matches the kind.
 */
export async function getModelForItem(db: D1Database, kind: string, itemKey: string): Promise<ItemModel | null> {
  return db
    .prepare("SELECT manifest, bytes_stock AS bytesStock FROM item_models WHERE kind = ? AND item_key = ?")
    .bind(kind, itemKey)
    .first<ItemModel>();
}
