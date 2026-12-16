/**
 * GET /api/search — one search box for the whole site (UX overhaul plan 13,
 * design §5). Ships, items, locations and missions, each up to `limit`
 * entries of { kind, name, subtitle, href, render }.
 *
 * Seeds use the made-up token "Qzv" so they cannot collide with the baseline
 * data in the test schema.
 */
import { describe, it, expect, beforeAll, vi } from "vitest";
import { SELF, env } from "cloudflare:test";
import { setupTestDatabase, TEST_GAME_VERSION_ID } from "./apply-migrations";
import { normaliseQuery, searchCacheKey, buildSearchStatements, SEARCH_KINDS, missionTypeLabel } from "../src/lib/search";

const V = TEST_GAME_VERSION_ID;

async function seed(db: D1Database) {
  const ship = (slug: string, name: string, extra: { npc?: 1; paint?: 1; removed?: 1; cls?: string } = {}) =>
    db.prepare(
      `INSERT INTO vehicles (slug, name, class_name, manufacturer_id, is_npc_only, is_paint_variant, removed, game_version_id)
       VALUES (?, ?, ?, 1, ?, ?, ?, ?)`,
    ).bind(slug, name, extra.cls ?? null, extra.npc ?? 0, extra.paint ?? 0, extra.removed ?? 0, V);

  await db.batch([
    ship("qzv-arrow", "Qzv Arrow", { cls: "QZV_Arrow" }),
    ship("big-qzv", "Big Qzv Hauler"),
    ship("aqzvy", "Aqzvy Tender"),
    ship("qzv-npc", "Qzv Patrol", { npc: 1 }),
    ship("qzv-paint", "Qzv Arrow Paint", { paint: 1 }),
    ship("qzv-removed", "Qzv Retired", { removed: 1 }),
    // Seven more prefix matches for the limit checks.
    ...Array.from({ length: 7 }, (_, i) => ship(`qzv-fleet-${i}`, `Qzv Fleet ${i}`)),
    db.prepare(
      `INSERT INTO item_renders (kind, item_key, variant, view, hash, width, height, source_version)
       VALUES ('vehicle', 'qzv_arrow', '', 'iso', 'qzvhash', 2048, 1536, 'test')`,
    ),
    db.prepare(
      `INSERT INTO loot_map (uuid, name, category, type, manufacturer_name, game_version_id)
       VALUES ('qzv-item-1', 'Qzv Rifle', 'weapon', 'WeaponPersonal', 'Behring', ?)`,
    ).bind(V),
    db.prepare(
      `INSERT INTO loot_map (uuid, name, category, type, is_deleted, game_version_id)
       VALUES ('qzv-item-gone', 'Qzv Old Rifle', 'weapon', 'WeaponPersonal', 1, ?)`,
    ).bind(V),
    db.prepare(
      `INSERT INTO star_map_locations (uuid, name, slug, location_type, game_version_id)
       VALUES ('qzv-loc-1', 'Qzv Station', 'qzv-station', 'space_station', ?)`,
    ).bind(V),
    db.prepare(
      `INSERT INTO star_map_locations (uuid, name, slug, location_type, game_version_id)
       VALUES ('qzv-parent', 'Hurston Prime', 'hurston-prime', 'unknown', ?)`,
    ).bind(V),
    db.prepare(
      `INSERT INTO star_map_locations (uuid, name, slug, location_type, parent_uuid, game_version_id)
       VALUES ('qzv-loc-2', 'Qzv Outpost', 'qzv-outpost', 'unknown', 'qzv-parent', ?)`,
    ).bind(V),
    db.prepare(
      `INSERT INTO star_map_locations (uuid, name, slug, location_type, game_version_id)
       VALUES ('qzv-loc-cluster', 'Qzv Clusterparent', 'qzv-clusterparent', 'unknown', ?)`,
    ).bind(V),
    db.prepare(
      `INSERT INTO missions (uuid, title, mission_giver, mission_type, game_version_id)
       VALUES ('qzv-m-1', 'Qzv Bounty', 'northrock_bounty', 'bountyhunter', ?)`,
    ).bind(V),
    // Same title twice: one result.
    db.prepare(
      `INSERT INTO missions (uuid, title, mission_giver, mission_type, game_version_id)
       VALUES ('qzv-m-2', 'Qzv Bounty', 'northrock_bounty', 'bountyhunter', ?)`,
    ).bind(V),
    db.prepare(
      `INSERT INTO missions (uuid, title, not_for_release, game_version_id)
       VALUES ('qzv-m-hidden', 'Qzv Secret', 1, ?)`,
    ).bind(V),
    db.prepare(
      `INSERT INTO missions (uuid, title, game_version_id)
       VALUES ('qzv-m-template', 'Qzv Kill {Creature}', ?)`,
    ).bind(V),
    // Internal keys used as titles (lower case, no spaces) are hidden; a
    // one-word title with a capital ("Qzvbait") is real and stays.
    db.prepare(
      `INSERT INTO missions (uuid, title, game_version_id)
       VALUES ('qzv-m-key', 'haulcargo_qzv_test', ?)`,
    ).bind(V),
    db.prepare(
      `INSERT INTO missions (uuid, title, game_version_id)
       VALUES ('qzv-m-key2', 'qzvdestroy', ?)`,
    ).bind(V),
    db.prepare(
      `INSERT INTO missions (uuid, title, game_version_id)
       VALUES ('qzv-m-oneword', 'Qzvbait', ?)`,
    ).bind(V),
  ]);
}

type Entry = { kind: string; name: string; subtitle: string | null; href: string; render: { hash: string } | null };
type Result = Record<(typeof SEARCH_KINDS)[number], Entry[]>;

async function search(qs: string): Promise<{ status: number; body: Result }> {
  const res = await SELF.fetch(`http://localhost/api/search?${qs}`);
  return { status: res.status, body: (await res.json()) as Result };
}

const names = (entries: Entry[]) => entries.map((e) => e.name);

describe("GET /api/search", () => {
  beforeAll(async () => {
    await setupTestDatabase(env.DB);
    await seed(env.DB);
  });

  it("needs no sign-in and returns the four kinds", async () => {
    const { status, body } = await search("q=qzv");
    expect(status).toBe(200);
    expect(Object.keys(body).sort()).toEqual(["items", "locations", "missions", "ships"]);
  });

  it("returns four empty arrays for a query under two characters", async () => {
    for (const qs of ["q=", "q=%20q%20", "", "q=%20%20%20"]) {
      const { status, body } = await search(qs);
      expect(status).toBe(200);
      expect(body).toEqual({ ships: [], items: [], locations: [], missions: [] });
    }
  });

  it("shapes each entry as { kind, name, subtitle, href, render }", async () => {
    const { body } = await search("q=qzv%20arrow");
    expect(body.ships[0]).toEqual({
      kind: "ship",
      name: "Qzv Arrow",
      subtitle: "Generic",
      href: "/ships/qzv-arrow",
      render: expect.objectContaining({ hash: "qzvhash" }),
    });
  });

  it("links each kind to its own page", async () => {
    const { body } = await search("q=qzv");
    expect(body.items[0]).toMatchObject({ kind: "item", name: "Qzv Rifle", href: "/loot/qzv-item-1/detail" });
    expect(body.locations.find((l) => l.name === "Qzv Station")).toMatchObject({ kind: "location", name: "Qzv Station", href: "/poi/qzv-station", subtitle: "Space station" });
    expect(body.missions[0]).toMatchObject({ kind: "mission", name: "Qzv Bounty", href: "/missions?q=Qzv%20Bounty", subtitle: "Bounty hunter" });
  });

  it("matches case-insensitively: name prefix, then word start, then anywhere", async () => {
    const { body } = await search("q=QZV&limit=20");
    const ships = names(body.ships);
    expect(ships[0]).toBe("Qzv Arrow");
    // Ship names start with the maker, so a model name is a word-start match.
    expect(ships.slice(-2)).toEqual(["Big Qzv Hauler", "Aqzvy Tender"]);
  });

  it("gives a location its parent as the subtitle", async () => {
    const { body } = await search("q=qzv%20outpost");
    expect(body.locations[0]).toMatchObject({ name: "Qzv Outpost", subtitle: "Hurston Prime" });
  });

  it("defaults to five per kind and caps the limit at twenty", async () => {
    expect((await search("q=qzv")).body.ships).toHaveLength(5);
    expect((await search("q=qzv&limit=3")).body.ships).toHaveLength(3);
    // 10 visible ships contain "qzv": the cap is not reached, but limit=500 is accepted.
    expect((await search("q=qzv&limit=500")).body.ships).toHaveLength(10);
    expect((await search("q=qzv&limit=abc")).body.ships).toHaveLength(5);
  });

  it("leaves out what the list pages hide", async () => {
    const { body } = await search("q=qzv&limit=20");
    expect(names(body.ships)).not.toContain("Qzv Patrol");
    expect(names(body.ships)).not.toContain("Qzv Arrow Paint");
    expect(names(body.ships)).not.toContain("Qzv Retired");
    expect(names(body.items)).not.toContain("Qzv Old Rifle");
    expect(names(body.locations)).not.toContain("Qzv Clusterparent");
    expect(names(body.missions)).not.toContain("Qzv Secret");
    expect(names(body.missions)).not.toContain("Qzv Kill {Creature}");
    expect(names(body.missions)).not.toContain("haulcargo_qzv_test");
    expect(names(body.missions)).not.toContain("qzvdestroy");
    expect(names(body.missions)).toContain("Qzvbait");
  });

  it("returns a mission title once, however many missions share it", async () => {
    const { body } = await search("q=qzv%20bounty");
    expect(names(body.missions)).toEqual(["Qzv Bounty"]);
  });

  it("treats % and _ in the query as text, not wildcards", async () => {
    const { body } = await search("q=%25%25");
    expect(body).toEqual({ ships: [], items: [], locations: [], missions: [] });
  });

  it("logs a query that finds nothing", async () => {
    const log = vi.spyOn(console, "log");
    await search("q=nothingmatchesthis");
    const lines = log.mock.calls.map((c) => String(c[0]));
    log.mockRestore();
    expect(lines.some((l) => l.includes('"event":"search_no_results"') && l.includes("nothingmatchesthis"))).toBe(true);
  });
});

describe("search helpers", () => {
  it("labels mission types in plain words", () => {
    // The mission_type values found in the live data.
    expect(missionTypeLabel("bountyhunter")).toBe("Bounty hunter");
    expect(missionTypeLabel("servicebeacon")).toBe("Service beacon");
    expect(missionTypeLabel("hauling_planetary")).toBe("Planetary hauling");
    expect(missionTypeLabel("hauling_interstellar")).toBe("Interstellar hauling");
    expect(missionTypeLabel("hauling")).toBe("Hauling");
    expect(missionTypeLabel("missiontype.delivery")).toBe("Delivery");
    expect(missionTypeLabel("missiontype.search")).toBe("Search and rescue");
    expect(missionTypeLabel("mercenary")).toBe("Mercenary");
    expect(missionTypeLabel("ecn")).toBe("ECN");
    expect(missionTypeLabel("unknown")).toBeNull();
    expect(missionTypeLabel(null)).toBeNull();
  });

  it("normalises the query: trimmed, lower-case, single spaces", () => {
    expect(normaliseQuery("  Qzv   ARROW ")).toBe("qzv arrow");
  });

  it("keys the cache by game version, normalised query and limit", () => {
    expect(searchCacheKey("4.10.3-live", "  Qzv   Arrow", 5)).toBe("search:4.10.3-live:5:qzv arrow");
    expect(searchCacheKey("4.10.3-live", "qzv arrow", 5)).toBe(searchCacheKey("4.10.3-live", "QZV ARROW", 5));
    expect(searchCacheKey("4.11.0-live", "qzv arrow", 5)).not.toBe(searchCacheKey("4.10.3-live", "qzv arrow", 5));
  });

  it("builds one statement per kind and no compound UNION", () => {
    const sqls: string[] = [];
    const fakeDb = {
      prepare(sql: string) {
        sqls.push(sql);
        return { bind: () => ({}) };
      },
    } as unknown as D1Database;
    const stmts = buildSearchStatements(fakeDb, "qzv", 5, false);
    expect(stmts).toHaveLength(4);
    expect(sqls).toHaveLength(4);
    for (const sql of sqls) expect(sql).not.toMatch(/\bUNION\b/i);
  });
});
