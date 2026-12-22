import { env } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { setupTestDatabase } from "./apply-migrations";
import { getLootSetBySlug } from "../src/db/queries";

/**
 * An uncached armour set page must not make D1 return every armour item in
 * full.
 *
 * A set's slug is computed from each item's name (extractSetName +
 * makeSetSlug), not stored, so finding a set's pieces means looking at every
 * armour, helmet and undersuit row. getLootSetBySlug used to read all of
 * those rows with every column and four EXISTS lookups each: on 5.0.0-live
 * that is 2,751 rows and 2.2 MB from D1 for a set of one to fifteen pieces.
 * Eight uncached requests at a time made D1 answer "D1 DB is overloaded. Too
 * many resources consumed within a 10 second window", and while that lasts
 * every D1 query on the site fails with HTTP 500 (2026-12-22).
 *
 * These tests wrap the D1 binding and record every row it returns.
 */

type Row = Record<string, unknown>;

/** `db`, recording into `rows` every row its statements return. */
function recordingDb(db: D1Database, rows: Row[]): D1Database {
  const wrap = (statement: D1PreparedStatement): D1PreparedStatement =>
    new Proxy(statement, {
      get(target, property) {
        if (property === "bind") {
          return (...values: unknown[]) => wrap(target.bind(...values));
        }
        if (property === "all") {
          return async () => {
            const result = await target.all<Row>();
            rows.push(...result.results);
            return result;
          };
        }
        if (property === "first") {
          return async () => {
            const row = await target.first<Row>();
            if (row) rows.push(row);
            return row;
          };
        }
        const value = Reflect.get(target, property, target);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  return new Proxy(db, {
    get(target, property) {
      if (property === "prepare") return (sql: string) => wrap(target.prepare(sql));
      const value = Reflect.get(target, property, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

const OTHER_SET_COUNT = 40;
const otherName = (n: number) => `Zzo${String(n).padStart(2, "0")} Armor Core`;
const OTHER_NAMES = new Set(Array.from({ length: OTHER_SET_COUNT }, (_, n) => otherName(n)));

/** Columns the slug is computed from, plus the id to fetch the piece by. */
const SLUG_COLUMNS = 3;

/** Most columns any recorded row of another set's item carries (0 when none was read). */
function widestOtherSetRow(rows: Row[]): number {
  const widths = rows
    .filter((row) => typeof row.name === "string" && OTHER_NAMES.has(row.name))
    .map((row) => Object.keys(row).length);
  return Math.max(0, ...widths);
}

describe("getLootSetBySlug reads from D1 only what the set page needs", () => {
  beforeAll(async () => {
    await setupTestDatabase(env.DB);
    const loot =
      "INSERT INTO loot_map (uuid, name, class_name, type, category, manufacturer_name, fps_armour_id, fps_helmet_id, game_version_id) VALUES (?, ?, ?, ?, ?, ?, (SELECT id FROM fps_armour WHERE uuid = ?), (SELECT id FROM fps_helmets WHERE uuid = ?), 1)";
    const location =
      "INSERT INTO loot_item_locations (loot_map_id, game_version_id, source_type, location_key) VALUES ((SELECT id FROM loot_map WHERE uuid = ?), 1, ?, ?)";
    await env.DB.batch([
      env.DB
        .prepare("INSERT INTO fps_armour (uuid, name, class_name, sub_type, resist_physical, game_version_id) VALUES (?, ?, ?, ?, ?, 1)")
        .bind("zzq-fa-core", "Zzq Armor Core", "zzq_armor_core_01", "Heavy", 0.6),
      env.DB
        .prepare("INSERT INTO fps_helmets (uuid, name, class_name, sub_type, atmosphere_capacity, game_version_id) VALUES (?, ?, ?, ?, ?, 1)")
        .bind("zzq-fh-helmet", "Zzq Armor Helmet", "zzq_armor_helmet_01", "Heavy", 90),
      // The set under test, inserted out of name order.
      env.DB.prepare(loot).bind("zzq-lm-legs", "Zzq Armor Legs", "zzq_armor_legs_01", "Char_Armor_Legs", "armour", "ZZQ", null, null),
      env.DB.prepare(loot).bind("zzq-lm-helmet", "Zzq Armor Helmet", "zzq_armor_helmet_01", "Char_Armor_Helmet", "helmet", "ZZQ", null, "zzq-fh-helmet"),
      env.DB.prepare(loot).bind("zzq-lm-core", "Zzq Armor Core", "zzq_armor_core_01", "Char_Armor_Torso", "armour", "ZZQ", "zzq-fa-core", null),
      // Forty one-piece sets that are not the set under test.
      ...Array.from({ length: OTHER_SET_COUNT }, (_, n) =>
        env.DB
          .prepare(loot)
          .bind(`zzo-lm-${n}`, otherName(n), `zzo${n}_armor_core_01`, "Char_Armor_Torso", "armour", "ZZO", null, null),
      ),
      env.DB.prepare(location).bind("zzq-lm-core", "container", "Cave_Zzq"),
      env.DB.prepare(location).bind("zzq-lm-helmet", "npc", "Zzq_Guard"),
      env.DB.prepare(location).bind("zzo-lm-0", "container", "Cave_Zzo"),
    ]);
  });

  it("reads no more than the slug columns of another set's items", async () => {
    const rows: Row[] = [];
    const set = await getLootSetBySlug(recordingDb(env.DB, rows), "zzq-armor");

    expect(set?.pieces).toHaveLength(3);
    expect(widestOtherSetRow(rows)).toBeLessThanOrEqual(SLUG_COLUMNS);
  });

  it("reads no full row at all for a slug that is not a set", async () => {
    const rows: Row[] = [];
    const set = await getLootSetBySlug(recordingDb(env.DB, rows), "zz-no-such-set");

    expect(set).toBeNull();
    expect(widestOtherSetRow(rows)).toBeLessThanOrEqual(SLUG_COLUMNS);
  });

  it("still returns each piece in name order with its flags, details and locations", async () => {
    const set = await getLootSetBySlug(env.DB, "zzq-armor");

    expect(set?.setName).toBe("Zzq Armor");
    expect(set?.manufacturer).toBe("ZZQ");
    const pieces = set!.pieces as (Row & {
      item_details: Row | null;
      locations: Record<string, Row[]>;
    })[];
    expect(pieces.map((piece) => piece.name)).toEqual(["Zzq Armor Core", "Zzq Armor Helmet", "Zzq Armor Legs"]);
    const [core, helmet, legs] = pieces;

    expect(core.uuid).toBe("zzq-lm-core");
    expect(core.class_name).toBe("zzq_armor_core_01");
    expect([core.has_containers, core.has_shops, core.has_npcs, core.has_contracts]).toEqual([1, 0, 0, 0]);
    expect(core.item_details).toMatchObject({ type: "Heavy", resist_physical: 0.6 });
    expect(core.locations.containers.map((l) => l.location_key)).toEqual(["Cave_Zzq"]);

    expect([helmet.has_containers, helmet.has_npcs]).toEqual([0, 1]);
    expect(helmet.item_details).toMatchObject({ type: "Heavy", atmosphere_capacity: 90 });
    expect(helmet.locations.npcs.map((l) => l.location_key)).toEqual(["Zzq_Guard"]);

    expect([legs.has_containers, legs.has_npcs]).toEqual([0, 0]);
    expect(legs.item_details).toBeNull();
    expect(legs.locations).toEqual({ containers: [], shops: [], npcs: [], contracts: [] });
  });
});
