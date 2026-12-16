import { Hono } from "hono";
import type { HonoEnv } from "../lib/types";
import { cachedJson } from "../lib/cache";
import { getActiveChannel, isPTUChannel } from "../lib/ptu";
import { logEvent } from "../lib/logger";
import {
  MIN_QUERY_LENGTH,
  SEARCH_KINDS,
  emptyResult,
  normaliseQuery,
  parseLimit,
  runSearch,
  searchCacheKey,
} from "../lib/search";

// Search results change only when game data does; an hour keeps a name many
// players type cheap without holding results long past a data load.
const SEARCH_TTL_SECONDS = 60 * 60;

/**
 * GET /api/search?q=&limit= — public, no sign-in (UX overhaul plan 13).
 * Returns { ships, items, locations, missions }, each up to `limit` entries
 * of { kind, name, subtitle, href, render }. A query under two characters
 * returns four empty arrays.
 */
export function searchRoutes<E extends HonoEnv>() {
  const routes = new Hono<E>();

  routes.get("/", async (c) => {
    const q = normaliseQuery(c.req.query("q") ?? "");
    if (q.length < MIN_QUERY_LENGTH) return c.json(emptyResult());

    const limit = parseLimit(c.req.query("limit"));
    const channel = getActiveChannel(c);
    const isPTU = isPTUChannel(channel);
    const db = c.env.DB;

    // The channel's current game version, so a data load never serves the
    // previous version's results from cache.
    const version = await db
      .prepare("SELECT code FROM game_versions WHERE channel = ? ORDER BY is_default DESC, id DESC LIMIT 1")
      .bind(channel)
      .first<{ code: string }>();

    return cachedJson(
      c,
      searchCacheKey(version?.code ?? "unknown", q, limit),
      async () => {
        const result = await runSearch(db, q, limit, isPTU);
        if (SEARCH_KINDS.every((k) => result[k].length === 0)) {
          // Names players expect and cannot find (find-and-follow flow).
          logEvent("search_no_results", { q, channel });
        }
        return result;
      },
      { ttl: SEARCH_TTL_SECONDS },
    );
  });

  return routes;
}
