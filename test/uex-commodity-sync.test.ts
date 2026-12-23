import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import { SELF, env } from "cloudflare:test";
import { setupTestDatabase, TEST_GAME_VERSION_ID } from "./apply-migrations";
import { syncUexPrices } from "../src/lib/uex";

// The commodity sync wrote nothing on prod (2026-12-23): UEX prices commodities
// at its "commodity" terminals (TDD, Admin, mining outposts), and the terminal
// self-heal only ever mapped terminals that sell ITEMS. None of UEX's 135
// commodity terminals had a uex_terminal_id, so every price row was skipped.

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

const TERMINALS = [
  // Not in our data at all: a shop has to be created.
  { id: 9401, name: "TDD - Trade and Development Division - Area 18", company_name: "ArcCorp", type: "commodity", city_name: "Area 18" },
  // One UEX commodity terminal at Levski, and one unmapped admin terminal of ours there.
  { id: 9402, name: "Levski", type: "commodity", city_name: "Levski" },
  // Two UEX commodity terminals at New Babbage and one admin terminal of ours:
  // which is which can't be told, so neither may claim it.
  { id: 9403, name: "TDD - Trade and Development Division - Commons - New Babbage", company_name: "microTech", type: "commodity", city_name: "New Babbage" },
  { id: 9404, name: "MicroTech Planetary Services - Commons - New Babbage", company_name: "microTech", type: "commodity", city_name: "New Babbage" },
];

const PRICES = [
  { id_terminal: 9401, commodity_name: "Laranite", price_buy: 0, price_sell: 3000, date_modified: 1766000000 },
  { id_terminal: 9401, commodity_name: "Audio-Visual Equipment", price_buy: 400, price_sell: 0, date_modified: 1766000000 },
  { id_terminal: 9402, commodity_name: "Laranite", price_buy: 2500, price_sell: 0, date_modified: 1766000000 },
  { id_terminal: 9403, commodity_name: "Laranite", price_buy: 0, price_sell: 2900, date_modified: 1766000000 },
  { id_terminal: 9404, commodity_name: "Laranite", price_buy: 0, price_sell: 2950, date_modified: 1766000000 },
];

async function terminalId(db: D1Database, uexId: number): Promise<number | undefined> {
  const r = await db.prepare("SELECT id FROM terminals WHERE uex_terminal_id = ?").bind(uexId).first<{ id: number }>();
  return r?.id;
}

describe("syncUexPrices — commodities", () => {
  const db = env.DB;

  beforeAll(async () => {
    await setupTestDatabase(db);
    await db.batch([
      db.prepare("INSERT INTO trade_commodities (uuid, name, slug, category, game_version_id) VALUES ('tc-laranite', 'Laranite', 'laranite', 'minerals', ?)").bind(TEST_GAME_VERSION_ID),
      db.prepare("INSERT INTO trade_commodities (uuid, name, slug, category, game_version_id) VALUES ('tc-av', 'Audio-Visual Equipment', 'audio-visual-equipment', 'processedgoods', ?)").bind(TEST_GAME_VERSION_ID),
      db.prepare("INSERT INTO shops (uuid, name, slug, shop_type, location_label, game_version_id) VALUES ('p4k-admin-levski', 'Admin Levski', 'admin-levski', 'admin', 'Levski', ?)").bind(TEST_GAME_VERSION_ID),
      db.prepare("INSERT INTO shops (uuid, name, slug, shop_type, location_label, game_version_id) VALUES ('p4k-admin-nb', 'AdminOffice NewBabbage', 'adminoffice-newbabbage', 'admin', 'New Babbage', ?)").bind(TEST_GAME_VERSION_ID),
    ]);
    await db.batch([
      db.prepare("INSERT INTO terminals (uuid, shop_id, shop_name_key, terminal_type, game_version_id) SELECT 'p4k-term-levski', id, 'Admin Levski', 'commodity', ? FROM shops WHERE uuid = 'p4k-admin-levski'").bind(TEST_GAME_VERSION_ID),
      db.prepare("INSERT INTO terminals (uuid, shop_id, shop_name_key, terminal_type, game_version_id) SELECT 'p4k-term-nb', id, 'AdminOffice NewBabbage', 'commodity', ? FROM shops WHERE uuid = 'p4k-admin-nb'").bind(TEST_GAME_VERSION_ID),
    ]);
    // A base price row from the game files at Levski.
    await db
      .prepare("INSERT INTO terminal_inventory (terminal_id, item_uuid, item_type, item_name, base_buy_price, game_version_id) SELECT id, 'tc-laranite', 'item', 'Laranite', 2000, ? FROM terminals WHERE uuid = 'p4k-term-levski'")
      .bind(TEST_GAME_VERSION_ID)
      .run();

    mockUex({ terminals: TERMINALS, items_prices_all: [], commodities_prices_all: PRICES });
    const result = await syncUexPrices(db, "commodities");
    vi.restoreAllMocks();
    expect(result.errors).toEqual([]);
    expect(result.commodities).toBe(PRICES.length);
  });
  afterEach(() => vi.restoreAllMocks());

  it("creates an admin shop and terminal for a UEX commodity terminal we don't have", async () => {
    const s = await db
      .prepare("SELECT shop_type, data_source, location_label, display_name FROM shops WHERE uuid = 'uex-shop-9401'")
      .first<{ shop_type: string; data_source: string; location_label: string; display_name: string }>();
    expect(s).toEqual({
      shop_type: "admin",
      data_source: "uex",
      location_label: "Area 18",
      display_name: "TDD - Trade and Development Division - Area 18",
    });
    const t = await db.prepare("SELECT terminal_type FROM terminals WHERE uex_terminal_id = 9401").first<{ terminal_type: string }>();
    expect(t?.terminal_type).toBe("commodity");
  });

  it("maps the one admin terminal at a place with one UEX commodity terminal", async () => {
    const t = await db.prepare("SELECT uex_terminal_id FROM terminals WHERE uuid = 'p4k-term-levski'").first<{ uex_terminal_id: number }>();
    expect(t?.uex_terminal_id).toBe(9402);
    const dup = await db.prepare("SELECT COUNT(*) n FROM shops WHERE uuid = 'uex-shop-9402'").first<{ n: number }>();
    expect(dup?.n).toBe(0);
    // The game-file base price stays; UEX adds the latest price on the same row.
    const row = await db
      .prepare("SELECT base_buy_price, latest_buy_price, latest_source FROM terminal_inventory WHERE terminal_id = ? AND item_uuid = 'tc-laranite'")
      .bind(await terminalId(db, 9402))
      .first();
    expect(row).toEqual({ base_buy_price: 2000, latest_buy_price: 2500, latest_source: "uex" });
  });

  it("leaves an admin terminal unmapped when the place has several UEX commodity terminals", async () => {
    const t = await db.prepare("SELECT uex_terminal_id FROM terminals WHERE uuid = 'p4k-term-nb'").first<{ uex_terminal_id: number | null }>();
    expect(t?.uex_terminal_id).toBeNull();
    expect(await terminalId(db, 9403)).toBeDefined();
    expect(await terminalId(db, 9404)).toBeDefined();
  });

  it("matches UEX 'Audio-Visual Equipment' to our commodity of the same name", async () => {
    const row = await db
      .prepare("SELECT latest_buy_price FROM terminal_inventory WHERE terminal_id = ? AND item_uuid = 'tc-av'")
      .bind(await terminalId(db, 9401))
      .first<{ latest_buy_price: number }>();
    expect(row?.latest_buy_price).toBe(400);
  });

  it("writes nothing when UEX reports the same prices again", async () => {
    await db.prepare("UPDATE terminal_inventory SET latest_observed_at = '2000-01-01 00:00:00' WHERE latest_source = 'uex'").run();
    mockUex({ terminals: TERMINALS, items_prices_all: [], commodities_prices_all: PRICES });
    const again = await syncUexPrices(db, "commodities");
    expect(again.errors).toEqual([]);
    expect(again.commodities).toBe(0);
    const touched = await db
      .prepare("SELECT COUNT(*) n FROM terminal_inventory WHERE latest_source = 'uex' AND latest_observed_at <> '2000-01-01 00:00:00'")
      .first<{ n: number }>();
    expect(touched?.n).toBe(0);
  });

  it("writes a row whose price changed", async () => {
    const changed = PRICES.map((p) => (p.id_terminal === 9401 && p.commodity_name === "Laranite" ? { ...p, price_sell: 3100, date_modified: 1766100000 } : p));
    mockUex({ terminals: TERMINALS, items_prices_all: [], commodities_prices_all: changed });
    const again = await syncUexPrices(db, "commodities");
    expect(again.commodities).toBe(1);
    const row = await db
      .prepare("SELECT latest_sell_price FROM terminal_inventory WHERE terminal_id = ? AND item_uuid = 'tc-laranite'")
      .bind(await terminalId(db, 9401))
      .first<{ latest_sell_price: number }>();
    expect(row?.latest_sell_price).toBe(3100);
  });

  it("/api/gamedata/trade lists the UEX buy and sell prices", async () => {
    const res = await SELF.fetch("http://localhost/api/gamedata/trade");
    expect(res.status).toBe(200);
    const body = (await res.json()) as { commodities: Array<{ uuid: string; listings: Array<{ buy_price: number | null; sell_price: number | null; shop_display_name: string }> }> };
    const laranite = body.commodities.find((c) => c.uuid === "tc-laranite")!;
    expect(laranite.listings).toHaveLength(4);
    expect(laranite.listings.some((l) => l.buy_price === 2500)).toBe(true);
    expect(laranite.listings.some((l) => l.sell_price === 3100 && l.shop_display_name === "TDD - Trade and Development Division - Area 18")).toBe(true);
  });
});
