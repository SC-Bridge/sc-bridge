import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import { env } from "cloudflare:test";
import { setupTestDatabase, TEST_GAME_VERSION_ID } from "./apply-migrations";
import { syncUexPrices } from "../src/lib/uex";

// A ship's component, module and gadget lists are cached under loadout: and
// carry item buy prices from terminal_inventory (src/routes/loadout.ts), so a
// price sync that leaves them cached keeps serving the old prices for a day.

const UEX_TERMINAL_ID = 9201;

// The sync reads three UEX feeds; answer each by URL.
function mockUex(payloads: Record<string, unknown[]>) {
  vi.spyOn(globalThis, "fetch").mockImplementation(async (url: RequestInfo | URL) => {
    const u = String(url);
    const key = Object.keys(payloads).find((k) => u.includes(k));
    return new Response(JSON.stringify({ status: "ok", data: key ? payloads[key] : [] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  });
}

const LOADOUT_KEYS = [
  "loadout:components:purge-test-ship",
  "loadout:modules:purge-test-ship",
  "loadout:gadgets:purge-test-head",
];
// A cached ship page holds no shop price, so no price sync may clear it.
const SHIP_KEY = "ships:detail:purge-test-ship";
const LOOT_KEY = "loot:detail:purge-test-item:live";
const SHOP_KEYS = ["gd:shops:purge-test", "gd:shop-inv:purge-test-shop", "gd:trade:purge-test"];

describe("syncUexPrices cache purge", () => {
  const kv = env.SC_BRIDGE_CACHE;

  beforeAll(async () => {
    await setupTestDatabase(env.DB);
    await env.DB
      .prepare(
        `INSERT INTO shops (uuid, name, slug, shop_type, is_event, location_label, game_version_id)
         VALUES ('purge-test-shop', 'Purge Test Shop', 'purge-test-shop', 'ship_components', 0, 'Lorville', ?)`,
      )
      .bind(TEST_GAME_VERSION_ID)
      .run();
    const shop = await env.DB.prepare("SELECT id FROM shops WHERE uuid = 'purge-test-shop'").first<{ id: number }>();
    await env.DB.batch([
      env.DB
        .prepare(
          `INSERT INTO terminals (uuid, shop_id, shop_name_key, terminal_type, uex_terminal_id, game_version_id)
           VALUES ('purge-test-term', ?, 'SCShop_PurgeTest', 'item', ?, ?)`,
        )
        .bind(shop!.id, UEX_TERMINAL_ID, TEST_GAME_VERSION_ID),
      env.DB
        .prepare(
          `INSERT INTO trade_commodities (uuid, name, slug, category, game_version_id)
           VALUES ('purge-test-commodity', 'PurgeOre', 'purgeore', 'minerals', ?)`,
        )
        .bind(TEST_GAME_VERSION_ID),
    ]);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await Promise.all([...LOADOUT_KEYS, ...SHOP_KEYS, SHIP_KEY, LOOT_KEY].map((key) => kv.delete(key)));
  });

  const itemFeed = {
    terminals: [],
    items_prices_all: [
      { id_terminal: UEX_TERMINAL_ID, item_uuid: "purge-test-cooler", item_name: "Purge Test Cooler", price_buy: 4200, price_sell: 0 },
    ],
    commodities_prices_all: [],
  };

  it("clears the cached loot, shop and trade pages after an item price sync", async () => {
    await Promise.all([LOOT_KEY, ...SHOP_KEYS].map((key) => kv.put(key, "cached")));
    mockUex(itemFeed);

    const result = await syncUexPrices(env.DB, "items", kv);

    expect(result.errors).toEqual([]);
    expect(await kv.get(LOOT_KEY)).toBeNull();
    expect(await kv.get(SHOP_KEYS[0])).toBeNull();
    expect(await kv.get(SHOP_KEYS[1])).toBeNull();
    expect(await kv.get(SHOP_KEYS[2])).toBeNull();
  });

  it("clears cached loadout lists after an item price sync", async () => {
    await Promise.all([...LOADOUT_KEYS, SHIP_KEY].map((key) => kv.put(key, "cached")));
    mockUex(itemFeed);

    const result = await syncUexPrices(env.DB, "items", kv);

    expect(result.errors).toEqual([]);
    expect(result.items).toBe(1);
    expect(await kv.get(LOADOUT_KEYS[0])).toBeNull();
    expect(await kv.get(LOADOUT_KEYS[1])).toBeNull();
    expect(await kv.get(LOADOUT_KEYS[2])).toBeNull();
    expect(await kv.get(SHIP_KEY)).toBe("cached");
  });

  // The commodity sync runs every two hours and changes no item price.
  it("keeps cached loadout lists after a commodity-only price sync", async () => {
    await Promise.all([...LOADOUT_KEYS, LOOT_KEY].map((key) => kv.put(key, "cached")));
    mockUex({
      terminals: [],
      items_prices_all: [],
      commodities_prices_all: [
        { id_terminal: UEX_TERMINAL_ID, commodity_name: "PurgeOre", price_buy: 10, price_sell: 12 },
      ],
    });

    const result = await syncUexPrices(env.DB, "commodities", kv);

    expect(result.errors).toEqual([]);
    expect(result.commodities).toBe(1);
    expect(await kv.get(LOOT_KEY)).toBeNull();
    expect(await kv.get(LOADOUT_KEYS[0])).toBe("cached");
    expect(await kv.get(LOADOUT_KEYS[1])).toBe("cached");
    expect(await kv.get(LOADOUT_KEYS[2])).toBe("cached");
  });
});
