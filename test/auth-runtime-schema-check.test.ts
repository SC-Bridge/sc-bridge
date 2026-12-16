import { describe, it, expect } from "vitest";
import { env } from "cloudflare:test";
import { createAuth } from "../src/lib/auth";
import type { Env } from "../src/lib/types";

/**
 * Better Auth 1.7 runs a schema check before every request and shares the
 * in-flight check across requests on the cached auth instance. On Workers a
 * promise can only settle in the request that created it, so when that request
 * ends first the shared check never settles and every later request on the
 * isolate returns 500 until the isolate is replaced (staging 2026-12-15, prod
 * 2026-12-11). Schema drift is caught by better-auth-schema.test.ts in CI
 * instead, so the runtime check must stay off.
 */
describe("Better Auth — runtime schema check", () => {
  it("is not attached to the auth context", async () => {
    const auth = createAuth(env as unknown as Env);
    const ctx = await auth.$context;
    expect(ctx.checkSchema).toBeUndefined();
  });
});
