import { describe, it, expect, beforeAll } from "vitest";
import { SELF, env } from "cloudflare:test";
import { setupTestDatabase } from "./apply-migrations";
import { createTestUser, authHeaders, seedVehicle, seedFleetEntry } from "./helpers";

// The org profile draws the org's combined fleet in the same to-scale line-up
// as Fleet (UX overhaul plan 49), so the org fleet answer carries each ship's
// stock side view (with the publisher's scale, where measured) and its length.

async function seedShip(slug: string, className: string, length: number): Promise<number> {
  const id = await seedVehicle(env.DB, { slug: `${slug}-${crypto.randomUUID().slice(0, 6)}`, name: slug });
  await env.DB.prepare("UPDATE vehicles SET class_name = ?, length = ? WHERE id = ?").bind(className, length, id).run();
  return id;
}

describe("side view and length on the org fleet answer", () => {
  beforeAll(async () => {
    await setupTestDatabase(env.DB);
  });

  it("GET /api/orgs/:slug/fleet gives each ship its side view with its scale, and its length", async () => {
    const { userId, sessionToken } = await createTestUser(env.DB);
    const orgId = crypto.randomUUID();
    const now = new Date().toISOString();
    await env.DB.batch([
      env.DB.prepare("INSERT INTO organization (id, name, slug, createdAt) VALUES (?, 'Lineup Org', 'lineup-org', ?)").bind(orgId, now),
      env.DB.prepare("INSERT INTO member (id, organizationId, userId, role, createdAt) VALUES (?, ?, ?, 'member', ?)")
        .bind(crypto.randomUUID(), orgId, userId, now),
      env.DB.prepare(
        `INSERT INTO item_renders (kind, item_key, variant, view, hash, width, height, source_version, metres_per_pixel, span_m)
         VALUES ('vehicle', 'ol_carrack', '', 'side', 'c3c3c3c3c3c3c3c3', 2048, 512, '4.10.3-live', 0.0625, 126)`,
      ),
    ]);
    const scaled = await seedShip("ol-carrack", "ol_carrack", 126.5);
    const none = await seedShip("ol-nothing", "ol_nothing", 9);
    for (const id of [scaled, none]) {
      const fleetId = await seedFleetEntry(env.DB, userId, id);
      await env.DB.prepare("UPDATE user_fleet SET org_visibility = 'org' WHERE id = ?").bind(fleetId).run();
    }

    const res = await SELF.fetch("http://localhost/api/orgs/lineup-org/fleet", { headers: await authHeaders(sessionToken) });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { fleet: Array<Record<string, unknown>> };
    const bySlug = (s: string) => body.fleet.find((v) => v.vehicle_name === s)!;

    expect(bySlug("ol-carrack").length).toBe(126.5);
    expect(bySlug("ol-carrack").side_render).toEqual({
      hash: "c3c3c3c3c3c3c3c3", width: 2048, height: 512, view: "side", metres_per_pixel: 0.0625, span_m: 126,
    });
    expect(bySlug("ol-nothing").side_render).toBeNull();
    expect(bySlug("ol-nothing").length).toBe(9);
    expect(bySlug("ol-carrack")).not.toHaveProperty("side_render_hash");
  });
});
