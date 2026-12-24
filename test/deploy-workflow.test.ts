import { describe, it, expect } from "vitest";
import deployWorkflow from "../.github/workflows/deploy.yml?raw";

/**
 * Deploys to one branch run one at a time, in push order.
 *
 * Every push to main or staging starts a run of deploy.yml. With no
 * concurrency group, two runs deploy in parallel and the deploy job that
 * finishes last wins, whatever its commit. On 2026-12-23 two merges to staging
 * a minute apart left staging on the older commit's build, and the newer run's
 * smoke test failed against assets that were being swapped under it.
 */

/** The settings under the workflow's top-level `concurrency:` key. */
function workflowConcurrency(): Record<string, string> {
  const lines = deployWorkflow.split(/\r?\n/);
  const start = lines.findIndex((line) => /^concurrency:\s*$/.test(line));
  if (start < 0) return {};
  const settings: Record<string, string> = {};
  for (const line of lines.slice(start + 1)) {
    if (/^\S/.test(line)) break;
    const setting = line.split(" #")[0].match(/^\s+([\w-]+):\s*(.+?)\s*$/);
    if (setting) settings[setting[1]] = setting[2];
  }
  return settings;
}

describe("deploy workflow", () => {
  it("runs one branch's deploys one at a time, in push order, cancelling none", () => {
    expect(workflowConcurrency()).toEqual({
      group: "deploy-${{ github.ref }}",
      queue: "max",
      "cancel-in-progress": "false",
    });
  });
});
