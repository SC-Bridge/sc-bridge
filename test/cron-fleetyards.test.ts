import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { env, createScheduledController, createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import worker from "../src/index";
import { setupTestDatabase } from "./apply-migrations";
import { seedVehicle } from "./helpers";

/**
 * The 04:00 schedule keeps pledge prices fresh from Fleetyards, and that is all
 * it does.
 *
 * Ship production status comes from RSI's ship-matrix, so Fleetyards must not
 * write it. The loaner table is filled by hand from the tools repo, so the
 * schedule must not wipe and reload it.
 */

const t = `cfy${crypto.randomUUID().slice(0, 6)}`;
const IN_CONCEPT = 3;

async function runSchedule(cron: string): Promise<void> {
  const ctx = createExecutionContext();
  await worker.scheduled(
    createScheduledController({ cron }) as unknown as Parameters<typeof worker.scheduled>[0],
    env as unknown as Parameters<typeof worker.scheduled>[1],
    ctx,
  );
  await waitOnExecutionContext(ctx);
}

describe("04:00 schedule — Fleetyards pledge prices", () => {
  let concept: number;
  let loaded: number;

  beforeAll(async () => {
    await setupTestDatabase(env.DB);
    concept = await seedVehicle(env.DB, { slug: `${t}-odin`, name: `Odin ${t}`, production_status_id: IN_CONCEPT });
    loaded = await seedVehicle(env.DB, { slug: `${t}-idris`, name: `Idris ${t}` });
    await seedVehicle(env.DB, { slug: `${t}-cutlass`, name: `Cutlass ${t}` });
    await env.DB.prepare("UPDATE vehicles SET pledge_price = NULL WHERE id = ?").bind(concept).run();
    await env.DB
      .prepare("INSERT INTO vehicle_loaners (vehicle_id, loaner_id) VALUES (?, ?)")
      .bind(concept, loaded)
      .run();

    // Fleetyards disagrees on all three counts: it has a price, it calls the
    // ship flight ready, and it lists a different loaner.
    const items = [
      {
        slug: `${t}-odin`,
        name: `Odin ${t}`,
        productionStatus: "flight-ready",
        pledgePrice: 220,
        onSale: true,
        loaners: [{ slug: `${t}-cutlass`, name: `Cutlass ${t}` }],
      },
    ];
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ items }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })),
    );
    await runSchedule("0 4 * * *");
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it("sets the pledge price and on-sale flag from Fleetyards", async () => {
    const row = await env.DB
      .prepare("SELECT pledge_price, on_sale FROM vehicles WHERE id = ?")
      .bind(concept)
      .first<{ pledge_price: number | null; on_sale: number }>();
    expect(row).toEqual({ pledge_price: 220, on_sale: 1 });
  });

  it("leaves the ship's production status alone", async () => {
    const row = await env.DB
      .prepare("SELECT production_status_id FROM vehicles WHERE id = ?")
      .bind(concept)
      .first<{ production_status_id: number }>();
    expect(row!.production_status_id).toBe(IN_CONCEPT);
  });

  it("leaves the loaner table alone", async () => {
    const rows = await env.DB
      .prepare("SELECT loaner_id FROM vehicle_loaners WHERE vehicle_id = ?")
      .bind(concept)
      .all<{ loaner_id: number }>();
    expect(rows.results.map((r) => r.loaner_id)).toEqual([loaded]);
  });
});
