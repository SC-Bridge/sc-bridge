import { describe, it, expect, beforeAll } from "vitest";
import { SELF, env } from "cloudflare:test";
import { setupTestDatabase } from "./apply-migrations";
import { createTestUser, seedVehicle, seedFleetEntry } from "./helpers";

// The shared fleet page draws the same to-scale line-up as Fleet (UX overhaul
// plan 48), so the public answer carries each ship's stock side view (with
// the publisher's scale, where measured) and its length.

async function seedShip(slug: string, className: string, length: number): Promise<number> {
  const id = await seedVehicle(env.DB, { slug: `${slug}-${crypto.randomUUID().slice(0, 6)}`, name: slug });
  await env.DB.prepare("UPDATE vehicles SET class_name = ?, length = ? WHERE id = ?").bind(className, length, id).run();
  return id;
}

describe("side view and length on the public fleet answer", () => {
  beforeAll(async () => {
    await setupTestDatabase(env.DB);
  });

  it("GET /api/u/:handle/fleet gives each ship its side view with its scale, and its length", async () => {
    const { userId } = await createTestUser(env.DB);
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO user_rsi_profile (user_id, handle, verified_handle, verified_at, fetched_at)
         VALUES (?, 'lineup', 'lineup', datetime('now'), datetime('now'))`,
      ).bind(userId),
      env.DB.prepare(`INSERT INTO user_settings (user_id, key, value) VALUES (?, 'publicFleetShare', 'true')`).bind(userId),
      env.DB.prepare(
        `INSERT INTO item_renders (kind, item_key, variant, view, hash, width, height, source_version, metres_per_pixel, span_m)
         VALUES ('vehicle', 'pl_carrack', '', 'side', 'c2c2c2c2c2c2c2c2', 2048, 512, '4.10.3-live', 0.0625, 126)`,
      ),
    ]);
    const scaled = await seedShip("pl-carrack", "pl_carrack", 126.5);
    const none = await seedShip("pl-nothing", "pl_nothing", 9);
    for (const id of [scaled, none]) await seedFleetEntry(env.DB, userId, id);

    const res = await SELF.fetch("http://localhost/api/u/lineup/fleet");
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ships: Array<Record<string, unknown>> };
    const bySlug = (s: string) => body.ships.find((v) => v.vehicle_name === s)!;

    expect(bySlug("pl-carrack").length).toBe(126.5);
    expect(bySlug("pl-carrack").side_render).toEqual({
      hash: "c2c2c2c2c2c2c2c2", width: 2048, height: 512, view: "side", metres_per_pixel: 0.0625, span_m: 126,
    });
    expect(bySlug("pl-nothing").side_render).toBeNull();
    expect(bySlug("pl-nothing").length).toBe(9);
    expect(bySlug("pl-carrack")).not.toHaveProperty("side_render_hash");
  });
});
