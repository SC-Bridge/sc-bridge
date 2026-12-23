import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import { SELF, env } from "cloudflare:test";
import { setupTestDatabase } from "./apply-migrations";

/**
 * Email sign-up, verification and sign-in through the real Better Auth handler.
 *
 * Every other suite forges a session row and cookie (test/helpers.ts), so none
 * of them reaches Better Auth's own sign-up, verify-email, sign-in or sign-out
 * routes. A better-auth release that breaks one of those on Workers + D1 with
 * this site's settings (required email verification, the site's own password
 * hash, sign-in straight after verification) would pass all of them. These
 * steps run in order and share one account.
 */

// BETTER_AUTH_URL in vitest.config.ts: the only origin the handler trusts.
const ORIGIN = "http://localhost:8787";
const PASSWORD = "correct horse battery staple 42";

let email = "";
let verifyUrl = "";
let cookie = "";

function post(path: string, body: unknown, withCookie = ""): Promise<Response> {
  return SELF.fetch(`${ORIGIN}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: ORIGIN,
      ...(withCookie ? { Cookie: withCookie } : {}),
    },
    body: JSON.stringify(body),
    redirect: "manual",
  });
}

/** The cookies a response sets, as a browser would send them back. */
function cookiesFrom(res: Response): string {
  return res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
}

async function userRow(): Promise<{ id: string; emailVerified: number } | null> {
  return env.DB
    .prepare(`SELECT id, emailVerified FROM "user" WHERE email = ?`)
    .bind(email)
    .first<{ id: string; emailVerified: number }>();
}

async function sessionCount(userId: string): Promise<number> {
  const row = await env.DB
    .prepare(`SELECT count(*) AS n FROM "session" WHERE userId = ?`)
    .bind(userId)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

describe("Better Auth email sign-up, verification and sign-in", () => {
  beforeAll(async () => {
    await setupTestDatabase(env.DB);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("sign-up creates an unverified account and issues a verification link", async () => {
    email = `sign-in-flow-${crypto.randomUUID().slice(0, 8)}@example.com`;
    const logged = vi.spyOn(console, "log");

    const res = await post("/api/auth/sign-up/email", {
      name: "Sign-in Flow",
      email,
      password: PASSWORD,
    });

    expect(res.status).toBe(200);
    expect(cookiesFrom(res)).not.toContain("session_token");
    expect((await userRow())?.emailVerified).toBe(0);

    // Outside production the site logs the link it would email (src/lib/auth.ts).
    const prefix = `[auth:qa] verify-email URL for ${email}: `;
    const line = logged.mock.calls
      .map((args) => String(args[0]))
      .find((text) => text.startsWith(prefix));
    expect(line).toBeDefined();
    verifyUrl = (line ?? "").slice(prefix.length);
    expect(new URL(verifyUrl).pathname).toBe("/api/auth/verify-email");
  });

  it("sign-in is refused until the email is verified", async () => {
    const res = await post("/api/auth/sign-in/email", { email, password: PASSWORD });

    expect(res.status).toBe(403);
    expect(cookiesFrom(res)).not.toContain("session_token");
    const user = await userRow();
    expect(await sessionCount(user!.id)).toBe(0);
  });

  it("the verification link verifies the email and signs the browser in", async () => {
    const res = await SELF.fetch(verifyUrl, { redirect: "manual" });

    expect(res.status).toBe(302);
    expect(cookiesFrom(res)).toContain("better-auth.session_token=");
    const user = await userRow();
    expect(user?.emailVerified).toBe(1);
    expect(await sessionCount(user!.id)).toBe(1);
  });

  it("sign-in with the password gives a session the site accepts", async () => {
    const res = await post("/api/auth/sign-in/email", { email, password: PASSWORD });

    expect(res.status).toBe(200);
    cookie = cookiesFrom(res);
    expect(cookie).toContain("better-auth.session_token=");

    const session = await SELF.fetch(`${ORIGIN}/api/auth/get-session`, {
      headers: { Cookie: cookie },
    });
    expect(session.status).toBe(200);
    const body = (await session.json()) as { user?: { email?: string } } | null;
    expect(body?.user?.email).toBe(email);

    // The site's own session middleware, on a route that needs a signed-in user.
    const fleet = await SELF.fetch(`${ORIGIN}/api/vehicles`, {
      headers: { Cookie: cookie },
    });
    expect(fleet.status).toBe(200);
  });

  it("sign-in with a wrong password is refused", async () => {
    const res = await post("/api/auth/sign-in/email", { email, password: `${PASSWORD}!` });

    expect(res.status).toBe(401);
    expect(cookiesFrom(res)).not.toContain("session_token");
  });

  it("sign-out removes the session it was given", async () => {
    const user = await userRow();
    const before = await sessionCount(user!.id);

    const res = await post("/api/auth/sign-out", {}, cookie);

    expect(res.status).toBe(200);
    expect(await sessionCount(user!.id)).toBe(before - 1);
  });
});
