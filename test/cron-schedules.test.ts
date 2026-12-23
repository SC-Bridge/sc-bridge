import { describe, it, expect } from "vitest";
import wranglerToml from "../wrangler.toml?raw";
import workerSource from "../src/index.ts?raw";

/**
 * Scheduled work runs only when wrangler.toml registers its cron string.
 *
 * The scheduled handler in src/index.ts picks its work by matching the cron
 * string that fired. A `case` whose string is not in the production trigger
 * list never runs, and nothing reports it. The 04:00 Fleetyards case sat
 * unregistered from 2026-04-11, and two syncs were added to it afterwards in
 * the belief that it ran nightly.
 */

const CRON = /^\S+ \S+ \S+ \S+ \S+$/;

/** The cron strings wrangler.toml registers for one environment. */
function registeredCrons(environment: string): string[] {
  const header = `[env.${environment}.triggers]`;
  const start = wranglerToml.indexOf(header);
  if (start < 0) throw new Error(`${header} not found in wrangler.toml`);
  const open = wranglerToml.indexOf("[", wranglerToml.indexOf("crons", start));
  const close = wranglerToml.indexOf("]", open);
  return wranglerToml
    .slice(open + 1, close)
    .split("\n")
    .map((line) => line.split("#")[0].match(/"([^"]+)"/)?.[1])
    .filter((cron): cron is string => cron !== undefined);
}

/** The cron strings the scheduled handler has a case for. */
function handledCrons(): string[] {
  const start = workerSource.indexOf("async function runScheduledSync");
  if (start < 0) throw new Error("runScheduledSync not found in src/index.ts");
  const body = workerSource.slice(start, workerSource.indexOf("\n}\n", start));
  return [...body.matchAll(/case "([^"]+)":/g)].map((m) => m[1]).filter((cron) => CRON.test(cron));
}

describe("cron schedules", () => {
  it("production registers exactly the schedules the handler has a case for", () => {
    expect(registeredCrons("production").sort()).toEqual(handledCrons().sort());
  });
});
