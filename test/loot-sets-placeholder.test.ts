import { describe, it, expect, beforeAll } from "vitest";
import { env, SELF } from "cloudflare:test";
import { setupTestDatabase } from "./apply-migrations";
import { getArmourSetSlugsByItemName, getLootSets, getLootSetBySlug } from "../src/db/queries";

/**
 * 5.0.0 names unfinished items plain "PLACEHOLDER"; up to 4.x the game used
 * "<= PLACEHOLDER =>". On 5.0.0-live eight such armour rows from four makers
 * grouped into one set, listed at /loot/sets as "PLACEHOLDER". Neither name
 * is an armour set a player can find, so neither is listed or has a page.
 */
function lootRow(uuid: string, name: string, className: string, type: string, category: string, maker: string | null) {
  return env.DB
    .prepare(
      "INSERT INTO loot_map (uuid, name, class_name, type, category, manufacturer_name, game_version_id) VALUES (?, ?, ?, ?, ?, ?, 1)",
    )
    .bind(uuid, name, className, type, category, maker);
}

describe("armour sets leave out placeholder items", () => {
  beforeAll(async () => {
    await setupTestDatabase(env.DB);
    await env.DB.batch([
      lootRow("zzp-set-0001", "PLACEHOLDER", "zzp_specialist_medium_legs_04", "Char_Armor_Legs", "armour", "QRT"),
      lootRow("zzp-set-0002", "PLACEHOLDER", "zzp_combat_medium_helmet_05", "Char_Armor_Helmet", "helmet", "DOOM"),
      lootRow("zzp-set-0003", "PLACEHOLDER", "zzp_undersuit_01_05", "Char_Armor_Undersuit", "undersuit", "KSAR"),
      lootRow("zzp-set-0004", "<= PLACEHOLDER =>", "zzp_old_core_01", "Char_Armor_Torso", "armour", null),
      lootRow("zzp-set-0005", "Zzp Armor Core", "zzp_armor_core_01", "Char_Armor_Torso", "armour", null),
      lootRow("zzp-set-0006", "Zzp Armor Legs", "zzp_armor_legs_01", "Char_Armor_Legs", "armour", null),
    ]);
  });

  it("does not list a set named PLACEHOLDER", async () => {
    const sets = await getLootSets(env.DB);
    expect(sets.filter((s) => /placeholder/i.test(`${s.slug} ${s.setName}`))).toEqual([]);
  });

  it("still lists a real set", async () => {
    const sets = await getLootSets(env.DB);
    expect(sets.find((s) => s.slug === "zzp-armor")).toMatchObject({ setName: "Zzp Armor", pieceCount: 2 });
  });

  it("has no set page for PLACEHOLDER", async () => {
    expect(await getLootSetBySlug(env.DB, "placeholder")).toBeNull();
    const res = await SELF.fetch("http://localhost/api/loot/sets/placeholder");
    expect(res.status).toBe(404);
  });

  // Contract rewards link to a set page by item name; a link to the
  // placeholder "set" would open a page that does not exist.
  it("gives a placeholder item no set slug to link to", async () => {
    const slugs = await getArmourSetSlugsByItemName(env.DB, ["PLACEHOLDER", "<= PLACEHOLDER =>", "Zzp Armor Core"]);
    expect([...slugs.entries()]).toEqual([["Zzp Armor Core", "zzp-armor"]]);
  });
});
