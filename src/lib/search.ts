/**
 * Site search (UX overhaul plan 13, design §5): ships, items, locations and
 * missions by name. One case-insensitive prefix-or-contains query per kind,
 * run as one D1 batch. Not a compound UNION: D1 rejects compound SELECTs of
 * more than five terms, and the four kinds have different shapes anyway.
 *
 * Each kind shows what its list page shows: the same visibility rules, the
 * channel's tables (LIVE, or ptu_* on PTU). Prefix matches come first, then
 * contains matches, each alphabetical.
 */
import type { RenderRef } from "./types";
import { lootRenderJoin, renderCols, renderJoin, toRenderRef, type RenderCols } from "./renders";
import { resolveTable } from "./ptu";
import { lootVisibleWhere } from "../db/queries";

export const SEARCH_KINDS = ["ships", "items", "locations", "missions"] as const;
export type SearchKind = (typeof SEARCH_KINDS)[number];

export interface SearchEntry {
  kind: "ship" | "item" | "location" | "mission";
  name: string;
  subtitle: string | null;
  href: string;
  render: RenderRef | null;
}

export type SearchResult = Record<SearchKind, SearchEntry[]>;

export const MIN_QUERY_LENGTH = 2;
export const DEFAULT_LIMIT = 5;
export const MAX_LIMIT = 20;

export function emptyResult(): SearchResult {
  return { ships: [], items: [], locations: [], missions: [] };
}

/** Trimmed, lower-case, runs of whitespace folded to one space. */
export function normaliseQuery(q: string): string {
  return q.trim().toLowerCase().replace(/\s+/g, " ");
}

/** `limit` from the query string: default 5, at most 20, at least 1. */
export function parseLimit(raw: string | undefined): number {
  const n = Number.parseInt(raw ?? "", 10);
  if (!Number.isFinite(n) || n < 1) return DEFAULT_LIMIT;
  return Math.min(n, MAX_LIMIT);
}

/** Cache key per game version, normalised query and limit. */
export function searchCacheKey(versionCode: string, q: string, limit: number): string {
  return `search:${versionCode}:${limit}:${normaliseQuery(q)}`;
}

/** "space_station" → "Space station". */
function humanise(value: string | null | undefined): string | null {
  if (!value) return null;
  const text = value.replace(/_/g, " ").trim().toLowerCase();
  return text ? text[0].toUpperCase() + text.slice(1) : null;
}

// Mission-type keys that humanise() can't read: run-together words, CIG's
// shorthand, and the "hauling_<range>" family.
const MISSION_TYPE_LABELS: Record<string, string> = {
  bountyhunter: "Bounty hunter",
  servicebeacon: "Service beacon",
  search: "Search and rescue",
  ecn: "ECN",
};

/**
 * A mission's type in plain words: "missiontype.delivery" → "Delivery",
 * "hauling_planetary" → "Planetary hauling". missions.category is empty in the
 * live data and mission_giver holds internal keys, so the type is the subtitle.
 */
export function missionTypeLabel(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const key = raw.trim().toLowerCase().replace(/^missiontype\./, "");
  if (!key || key === "unknown") return null;
  if (MISSION_TYPE_LABELS[key]) return MISSION_TYPE_LABELS[key];
  const hauling = /^hauling_(\w+)$/.exec(key);
  if (hauling) return humanise(`${hauling[1]} hauling`);
  return humanise(key);
}

// LIKE patterns with %, _ and \ in the query taken as text.
function likePatterns(q: string): { contains: string; prefix: string; wordStart: string } {
  const esc = q.replace(/[\\%_]/g, (m) => `\\${m}`);
  return { contains: `%${esc}%`, prefix: `${esc}%`, wordStart: `% ${esc}%` };
}

// ?1 contains pattern, ?2 prefix pattern, ?3 limit, ?4 word-start pattern.
const matches = (expr: string) => `lower(${expr}) LIKE ?1 ESCAPE '\\'`;
// Name prefix first, then a match at the start of a later word (ship names
// start with the maker: "Anvil Arrow"), then anywhere; alphabetical within each.
const prefixFirst = (expr: string) =>
  `CASE WHEN lower(${expr}) LIKE ?2 ESCAPE '\\' THEN 0 WHEN lower(${expr}) LIKE ?4 ESCAPE '\\' THEN 1 ELSE 2 END, ${expr}`;

// A mission title CIG fills in per instance ("Kill {Creature}"): not readable
// in a list, so the missions list marks it a template; search leaves it out.
const MISSION_TITLE = "COALESCE(m.title, m.name)";

/**
 * The four statements, in SEARCH_KINDS order. `q` must already be normalised
 * and at least MIN_QUERY_LENGTH long.
 */
export function buildSearchStatements(db: D1Database, q: string, limit: number, isPTU: boolean): D1PreparedStatement[] {
  const t = (name: string) => resolveTable(name, isPTU);
  const { contains, prefix, wordStart } = likePatterns(q);

  const ships = db.prepare(
    `SELECT v.name, v.slug, m.name AS manufacturer, ${renderCols("r")}
     FROM ${t("vehicles")} v
     LEFT JOIN ${t("manufacturers")} m ON m.id = v.manufacturer_id
     ${renderJoin("r", "v.class_name")}
     WHERE v.is_paint_variant = 0 AND v.removed = 0 AND v.is_npc_only = 0
       AND v.slug IS NOT NULL AND ${matches("v.name")}
     ORDER BY ${prefixFirst("v.name")}
     LIMIT ?3`,
  );

  const items = db.prepare(
    `SELECT lm.uuid, lm.name, lm.category, lm.manufacturer_name, ${renderCols("r")}
     FROM ${t("loot_map")} lm
     ${lootRenderJoin("r", "lm.class_name")}
     WHERE ${lootVisibleWhere(t("loot_item_locations"), t("terminal_inventory"))}
       AND ${matches("lm.name")}
     ORDER BY ${prefixFirst("lm.name")}
     LIMIT ?3`,
  );

  // One row per name: a location can appear under several records. The
  // clusterparent rows are grouping records, hidden on the location pages too.
  // location_type is "unknown" for nearly every row, so the parent names it.
  const locations = db.prepare(
    `SELECT sml.name, MIN(sml.slug) AS slug, MIN(sml.location_type) AS location_type, MIN(p.name) AS parent
     FROM ${t("star_map_locations")} sml
     LEFT JOIN ${t("star_map_locations")} p ON p.uuid = sml.parent_uuid
     WHERE COALESCE(sml.removed, 0) = 0 AND COALESCE(sml.is_deleted, 0) = 0
       AND sml.slug IS NOT NULL
       AND sml.slug NOT LIKE '%clusterparent%' AND sml.name NOT LIKE '%clusterparent'
       AND ${matches("sml.name")}
     GROUP BY sml.name
     ORDER BY ${prefixFirst("sml.name")}
     LIMIT ?3`,
  );

  // One row per title: many generated missions share one.
  const missions = db.prepare(
    `SELECT ${MISSION_TITLE} AS title, MIN(COALESCE(m.category, m.mission_type)) AS mission_type
     FROM ${t("missions")} m
     WHERE COALESCE(m.not_for_release, 0) = 0
       AND COALESCE(m.removed, 0) = 0 AND COALESCE(m.is_deleted, 0) = 0
       AND ${MISSION_TITLE} IS NOT NULL
       AND ${MISSION_TITLE} NOT LIKE '%{%}%' AND ${MISSION_TITLE} NOT LIKE '%<var name=%'
       -- An internal key standing in for a title ("pu_delivery_dc_stanton",
       -- "haulcargo_mtest"): lower case with no spaces. Real one-word titles
       -- ("Payback") are capitalised. = compares case-sensitively.
       AND NOT (${MISSION_TITLE} NOT LIKE '% %' AND ${MISSION_TITLE} = lower(${MISSION_TITLE}))
       AND ${matches(MISSION_TITLE)}
     GROUP BY ${MISSION_TITLE}
     ORDER BY ${prefixFirst(MISSION_TITLE)}
     LIMIT ?3`,
  );

  return [ships, items, locations, missions].map((s) => s.bind(contains, prefix, limit, wordStart));
}

type ShipRow = RenderCols & { name: string; slug: string; manufacturer: string | null };
type ItemRow = RenderCols & { uuid: string; name: string; category: string | null; manufacturer_name: string | null };
type LocationRow = { name: string; slug: string; location_type: string | null; parent: string | null };
type MissionRow = { title: string; mission_type: string | null };

/** Run the search. `q` must already be normalised and long enough. */
export async function runSearch(db: D1Database, q: string, limit: number, isPTU: boolean): Promise<SearchResult> {
  const [ships, items, locations, missions] = await db.batch(buildSearchStatements(db, q, limit, isPTU));

  return {
    ships: (ships.results as ShipRow[]).map((r) => ({
      kind: "ship",
      name: r.name,
      subtitle: r.manufacturer ?? null,
      href: `/ships/${encodeURIComponent(r.slug)}`,
      render: toRenderRef(r),
    })),
    items: (items.results as ItemRow[]).map((r) => {
      const category = humanise(r.category);
      const maker = r.manufacturer_name?.trim() || null;
      return {
        kind: "item",
        name: r.name,
        subtitle: category && maker ? `${category} by ${maker}` : category ?? maker,
        href: `/loot/${encodeURIComponent(r.uuid)}/detail`,
        render: toRenderRef(r),
      };
    }),
    locations: (locations.results as LocationRow[]).map((r) => ({
      kind: "location",
      name: r.name,
      subtitle: r.parent ?? humanise(r.location_type === "unknown" ? null : r.location_type),
      href: `/poi/${encodeURIComponent(r.slug)}`,
      render: null,
    })),
    missions: (missions.results as MissionRow[]).map((r) => ({
      kind: "mission",
      name: r.title,
      subtitle: missionTypeLabel(r.mission_type),
      href: `/missions?q=${encodeURIComponent(r.title)}`,
      render: null,
    })),
  };
}
