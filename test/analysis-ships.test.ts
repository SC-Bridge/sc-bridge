import { describe, it, expect, beforeAll } from "vitest";
import { SELF, env } from "cloudflare:test";
import { setupTestDatabase } from "./apply-migrations";
import { createTestUser, authHeaders, seedVehicle } from "./helpers";
import { createRsiAccount } from "../src/lib/rsi-accounts";

// The My hangar overview (UX overhaul plan 40) draws the fleet as tiles from
// the analysis answer, so each ship needs its page address and size.

interface Ship {
  fleet_id: number;
  name: string;
  slug: string | null;
  size: string | null;
  custom_name: string | null;
  rsi_account_id: number | null;
}

let seq = 0;

async function seedShip(userId: string, accountId: number, name: string, size: string, customName: string | null = null) {
  seq++;
  const slug = `an-ships-${seq}`;
  const vehicleId = await seedVehicle(env.DB, { slug, name, size_label: size });
  await env.DB
    .prepare(
      `INSERT INTO user_fleet (user_id, vehicle_id, is_loaner, warbond, imported_at, rsi_account_id, custom_name)
       VALUES (?, ?, 0, 0, datetime('now'), ?, ?)`,
    )
    .bind(userId, vehicleId, accountId, customName)
    .run();
  return slug;
}

async function getShips(token: string, query = ""): Promise<Ship[]> {
  const res = await SELF.fetch(`http://localhost/api/analysis${query}`, { headers: await authHeaders(token) });
  expect(res.status).toBe(200);
  const body = (await res.json()) as { ships: Ship[] };
  return body.ships;
}

describe("Analysis lists the fleet's ships", () => {
  beforeAll(async () => {
    await setupTestDatabase(env.DB);
  });

  it("gives each ship its name, slug, size and custom name", async () => {
    const { userId, sessionToken } = await createTestUser(env.DB);
    const acct = await createRsiAccount(env.DB, userId, { handle: `ships${++seq}`, referralCode: null, placeholder: false });
    const bigSlug = await seedShip(userId, acct, "Big Hauler", "large", "Jean-Luc");
    const smallSlug = await seedShip(userId, acct, "Small Fighter", "small");

    const ships = await getShips(sessionToken);
    expect(ships).toHaveLength(2);
    const big = ships.find((s) => s.name === "Big Hauler");
    expect(big).toMatchObject({ slug: bigSlug, size: "large", custom_name: "Jean-Luc", rsi_account_id: acct });
    expect(typeof big?.fleet_id).toBe("number");
    expect(ships.find((s) => s.name === "Small Fighter")).toMatchObject({ slug: smallSlug, size: "small", custom_name: null });
  });

  // The Insurance page (UX overhaul plan 44) links each ship to its page.
  it("gives each insurance row its ship's slug", async () => {
    const { userId, sessionToken } = await createTestUser(env.DB);
    const acct = await createRsiAccount(env.DB, userId, { handle: `inslug${++seq}`, referralCode: null, placeholder: false });
    const slug = await seedShip(userId, acct, "Insured Hull", "medium");

    const res = await SELF.fetch("http://localhost/api/analysis", { headers: await authHeaders(sessionToken) });
    const body = (await res.json()) as { insurance_summary: Record<string, Array<{ ship_name: string; slug: string | null }>> };
    const rows = Object.values(body.insurance_summary).flat();
    expect(rows.find((r) => r.ship_name === "Insured Hull")?.slug).toBe(slug);
  });

  it("follows the account selection", async () => {
    const { userId, sessionToken } = await createTestUser(env.DB);
    const a = await createRsiAccount(env.DB, userId, { handle: `shipsa${++seq}`, referralCode: null, placeholder: false });
    const b = await createRsiAccount(env.DB, userId, { handle: `shipsb${++seq}`, referralCode: null, placeholder: false });
    await seedShip(userId, a, "Alpha Hull", "medium");
    await seedShip(userId, b, "Bravo Hull", "snub");

    expect((await getShips(sessionToken, `?accounts=${b}`)).map((s) => s.name)).toEqual(["Bravo Hull"]);
    expect((await getShips(sessionToken)).map((s) => s.name).sort()).toEqual(["Alpha Hull", "Bravo Hull"]);
  });
});
