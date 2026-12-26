import { env, SELF } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { setupTestDatabase } from "./apply-migrations";
import { createTestUser, authHeaders } from "./helpers";

/**
 * POST /api/companion/events takes batches from the SC Bridge Companion.
 * Events come from two places on the player's PC: Game.log ("log") and the
 * game's own telemetry stream ("telemetry"). A batch holding a telemetry
 * event must be stored like any other, or the companion sends the same
 * refused batch again and again and never syncs anything after it.
 */
describe("POST /api/companion/events", () => {
  let sessionToken: string;
  let userId: string;

  beforeAll(async () => {
    await setupTestDatabase(env.DB);
    const user = await createTestUser(env.DB);
    sessionToken = user.sessionToken;
    userId = user.userId;
  });

  const post = async (events: unknown[]) =>
    SELF.fetch("http://localhost/api/companion/events", {
      method: "POST",
      headers: { ...(await authHeaders(sessionToken)), "Content-Type": "application/json" },
      body: JSON.stringify({ events }),
    });

  it("stores a batch holding Game.log and telemetry events", async () => {
    const res = await post([
      { type: "ship_boarded", source: "log", timestamp: "2026-12-27T10:00:00Z", data: { ship: "Test Ship" } },
      {
        type: "telemetry_uec_balance_changed",
        source: "telemetry",
        timestamp: "2026-12-27T10:00:05Z",
        data: { previous_balance: "1500", new_balance: "26500", while_offline: "true" },
      },
      {
        type: "telemetry_crime_stat_changed",
        source: "telemetry",
        timestamp: "2026-12-27T10:01:00Z",
        data: { previous_crime_stat: "0", new_crime_stat: "2" },
      },
    ]);
    expect(res.status).toBe(200);
    expect(((await res.json()) as { stored: number }).stored).toBe(3);

    const rows = await env.DB
      .prepare("SELECT type, source, data_json FROM companion_events WHERE user_id = ? ORDER BY id")
      .bind(userId)
      .all<{ type: string; source: string; data_json: string }>();
    expect(rows.results.map((r) => [r.type, r.source])).toEqual([
      ["ship_boarded", "log"],
      ["telemetry_uec_balance_changed", "telemetry"],
      ["telemetry_crime_stat_changed", "telemetry"],
    ]);
    expect(JSON.parse(rows.results[1].data_json)).toEqual({
      previous_balance: "1500",
      new_balance: "26500",
      while_offline: "true",
    });
  });

  it("still refuses a source the companion never sends", async () => {
    const res = await post([{ type: "ship_boarded", source: "mod", timestamp: "2026-12-27T10:00:00Z", data: {} }]);
    expect(res.status).toBe(400);
  });
});
