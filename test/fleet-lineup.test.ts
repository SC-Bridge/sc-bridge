import { describe, it, expect, beforeAll } from "vitest";
import { SELF, env } from "cloudflare:test";
import { setupTestDatabase } from "./apply-migrations";
import { createTestUser, authHeaders, seedVehicle, seedFleetEntry } from "./helpers";

// The Fleet page's to-scale line-up (UX overhaul plan 41) draws each ship's
// stock side view at its real size, so the fleet and loaner answers carry the
// side view (with the publisher's scale, where measured) and the ship's length.

async function seedShip(slug: string, className: string, length: number, productionStatusId = 1): Promise<number> {
  const id = await seedVehicle(env.DB, { slug: `${slug}-${crypto.randomUUID().slice(0, 6)}`, name: slug, production_status_id: productionStatusId });
  await env.DB.prepare("UPDATE vehicles SET class_name = ?, length = ? WHERE id = ?").bind(className, length, id).run();
  return id;
}

function sideRender(itemKey: string, hash: string, mpp: number | null, span: number | null) {
  return env.DB
    .prepare(
      `INSERT INTO item_renders (kind, item_key, variant, view, hash, width, height, source_version, metres_per_pixel, span_m)
       VALUES ('vehicle', ?, '', 'side', ?, 2048, 512, '4.10.3-live', ?, ?)`,
    )
    .bind(itemKey, hash, mpp, span);
}

describe("side view and length on the fleet answers", () => {
  beforeAll(async () => {
    await setupTestDatabase(env.DB);
  });

  it("GET /api/vehicles gives each ship its side view with its scale, and its length", async () => {
    const { userId, sessionToken } = await createTestUser(env.DB);
    const scaled = await seedShip("lu-carrack", "lu_carrack", 126.5);
    const plain = await seedShip("lu-arrow", "lu_arrow", 16);
    const none = await seedShip("lu-nothing", "lu_nothing", 9);
    await env.DB.batch([
      sideRender("lu_carrack", "c1c1c1c1c1c1c1c1", 0.0625, 126),
      sideRender("lu_arrow", "a1a1a1a1a1a1a1a1", null, null),
    ]);
    for (const id of [scaled, plain, none]) await seedFleetEntry(env.DB, userId, id);

    const res = await SELF.fetch("http://localhost/api/vehicles", { headers: await authHeaders(sessionToken) });
    expect(res.status).toBe(200);
    const fleet = (await res.json()) as Array<Record<string, unknown>>;
    const bySlug = (s: string) => fleet.find((v) => v.vehicle_name === s)!;

    expect(bySlug("lu-carrack").length).toBe(126.5);
    expect(bySlug("lu-carrack").side_render).toEqual({
      hash: "c1c1c1c1c1c1c1c1", width: 2048, height: 512, view: "side", metres_per_pixel: 0.0625, span_m: 126,
    });
    expect(bySlug("lu-arrow").side_render).toEqual({ hash: "a1a1a1a1a1a1a1a1", width: 2048, height: 512, view: "side" });
    expect(bySlug("lu-nothing").side_render).toBeNull();
    expect(bySlug("lu-nothing").length).toBe(9);
    expect(bySlug("lu-carrack")).not.toHaveProperty("side_render_hash");
  });

  it("GET /api/vehicles/loaners gives each loaner its side view and length", async () => {
    const { userId, sessionToken } = await createTestUser(env.DB);
    const concept = await seedShip("lu-odin", "lu_odin", 400, 3);
    const loaner = await seedShip("lu-polaris", "lu_polaris", 155);
    await env.DB.batch([
      env.DB.prepare("INSERT OR IGNORE INTO vehicle_loaners (vehicle_id, loaner_id) VALUES (?, ?)").bind(concept, loaner),
      sideRender("lu_polaris", "d1d1d1d1d1d1d1d1", 0.1, 155),
    ]);
    await seedFleetEntry(env.DB, userId, concept);

    const res = await SELF.fetch("http://localhost/api/vehicles/loaners", { headers: await authHeaders(sessionToken) });
    const loaners = (await res.json()) as Array<Record<string, unknown>>;
    expect(loaners).toHaveLength(1);
    expect(loaners[0].length).toBe(155);
    expect(loaners[0].side_render).toEqual({
      hash: "d1d1d1d1d1d1d1d1", width: 2048, height: 512, view: "side", metres_per_pixel: 0.1, span_m: 155,
    });
  });
});
