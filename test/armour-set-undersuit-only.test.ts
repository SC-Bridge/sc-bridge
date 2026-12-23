import { describe, it, expect, beforeAll } from "vitest";
import { env, SELF } from "cloudflare:test";
import { setupTestDatabase } from "./apply-migrations";
import { armourSetRenderKey } from "../src/lib/loot-sets";

/**
 * An armour set's render key leaves the undersuit out, because the renderer
 * adds one under every set. A set made of undersuits only (Beacon, ForceFlex
 * Black/Red, Odyssey II Alpha and Venture Olive/Black on 5.0.0-live) was left
 * with an empty key, so its render was never looked up. Such a set is keyed
 * by all its pieces. The render publisher (scripts/renders/link.py
 * armour_set_key) follows the same rule.
 */
describe("armourSetRenderKey — a set of undersuits only", () => {
  it("keeps every piece when dropping undersuits would leave nothing", () => {
    expect(
      armourSetRenderKey(
        ["rsi_deckcrew_undersuit_01_01_carrack", "Mannequin_Undersuit", "rsi_deckcrew_undersuit_01_01_01"],
        ["mannequin_undersuit", "rsi_deckcrew_undersuit_01_01_01", "rsi_deckcrew_undersuit_01_01_carrack"],
      ),
    ).toBe("mannequin_undersuit,rsi_deckcrew_undersuit_01_01_01,rsi_deckcrew_undersuit_01_01_carrack");
  });

  // Shared parity vector: scripts/renders/link.py armour_set_key must give the same.
  it("lower-cases, dedupes and sorts the kept undersuits (parity vector with the publisher)", () => {
    expect(armourSetRenderKey(["UndS_B", "unds_a", "UNDS_A"], ["unds_a", "UndS_B"])).toBe("unds_a,unds_b");
  });

  it("still drops the undersuit when the set has any other piece", () => {
    expect(armourSetRenderKey(["kap_core", "UndS_A", "unds_b"], ["unds_a", "unds_b"])).toBe("kap_core");
  });

  it("gives an empty key when there are no pieces", () => {
    expect(armourSetRenderKey([], ["unds_a"])).toBe("");
  });
});

describe("render on an armour set of undersuits only", () => {
  const RENDER =
    "INSERT INTO item_renders (kind, item_key, variant, view, hash, width, height, source_version) VALUES (?, ?, '', ?, ?, 1024, 2048, '5.0.0-live')";
  const ARMOUR = "INSERT INTO fps_armour (uuid, name, class_name, sub_type, game_version_id) VALUES (?, ?, ?, 'UNDEFINED', 1)";
  const LOOT =
    "INSERT INTO loot_map (uuid, name, class_name, type, category, game_version_id) VALUES (?, ?, ?, 'Char_Armor_Undersuit', 'undersuit', 1)";

  beforeAll(async () => {
    await setupTestDatabase(env.DB);
    await env.DB.batch([
      env.DB.prepare(ARMOUR).bind("zzu-fa-1", "Zzu Deck Undersuit", "ZZU_Deck_Undersuit_01"),
      env.DB.prepare(ARMOUR).bind("zzu-fa-2", "Zzu Deck Undersuit", "zzu_deck_undersuit_02"),
      env.DB.prepare(LOOT).bind("zzu-set-0001", "Zzu Deck Undersuit", "ZZU_Deck_Undersuit_01"),
      env.DB.prepare(LOOT).bind("zzu-set-0002", "Zzu Deck Undersuit", "zzu_deck_undersuit_02"),
      env.DB.prepare(RENDER).bind("armour_set", "zzu_deck_undersuit_01,zzu_deck_undersuit_02", "worn_male", "d7d7d7d7d7d7d7d7"),
    ]);
  });

  it("GET /api/loot/sets/:setSlug returns the render keyed by all the undersuits", async () => {
    const res = await SELF.fetch("http://localhost/api/loot/sets/zzu-deck");
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      pieces: unknown[];
      render: { hash: string; view: string } | null;
      render_item_key: string | null;
    };
    expect(body.pieces).toHaveLength(2);
    expect(body.render_item_key).toBe("zzu_deck_undersuit_01,zzu_deck_undersuit_02");
    expect(body.render).toMatchObject({ hash: "d7d7d7d7d7d7d7d7", view: "worn_male" });
  });

  it("GET /api/renders/armour_set/:itemKey serves that key to the large view", async () => {
    const res = await SELF.fetch("http://localhost/api/renders/armour_set/zzu_deck_undersuit_01,zzu_deck_undersuit_02");
    expect(res.status).toBe(200);
    const body = (await res.json()) as { variants: unknown[] };
    expect(body.variants).toHaveLength(1);
  });
});
