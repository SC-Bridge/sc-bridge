import { describe, it, expect, beforeAll } from "vitest";
import { SELF, env } from "cloudflare:test";
import { setupTestDatabase } from "./apply-migrations";
import { seedLootItem } from "./helpers";

// The item detail page links to the blueprint that makes the item (UX overhaul
// plan 22), so GET /api/loot/:uuid names it: blueprints whose output_item is
// the item's class name, matched without regard to case.
describe("Loot item detail — blueprints that make it", () => {
  beforeAll(async () => {
    await setupTestDatabase(env.DB);
  });

  it("lists each blueprint whose output is the item", async () => {
    const { uuid } = await seedLootItem(env.DB, { name: "Blueprinted Rifle", type: "Weapon" });
    await env.DB.prepare("UPDATE loot_map SET class_name = ? WHERE uuid = ?").bind("bpd_rifle_01", uuid).run();
    await env.DB.prepare(
      `INSERT INTO crafting_blueprints (uuid, tag, name, type, sub_type, output_item, craft_time_seconds)
       VALUES (?, 'BP_BPD', 'Bpd Rifle 01', 'weapons', 'rifle', 'BPD_Rifle_01', 90)`,
    ).bind(crypto.randomUUID()).run();
    const { id } = (await env.DB.prepare("SELECT id FROM crafting_blueprints WHERE tag = 'BP_BPD'").first<{ id: number }>())!;

    const res = await SELF.fetch(`http://localhost/api/loot/${uuid}`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { blueprints: { id: number; craft_time_seconds: number }[] };
    expect(body.blueprints).toEqual([{ id, craft_time_seconds: 90 }]);
  });

  it("gives an empty list when nothing makes the item", async () => {
    const { uuid } = await seedLootItem(env.DB, { name: "Unmade Helmet", type: "Armor" });
    const res = await SELF.fetch(`http://localhost/api/loot/${uuid}`);
    const body = (await res.json()) as { blueprints: unknown[] };
    expect(body.blueprints).toEqual([]);
  });
});
