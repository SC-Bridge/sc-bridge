import { describe, it, expect } from "vitest";
import { SELF } from "cloudflare:test";

/**
 * The SPA catch-all serves index.html for any unknown path, so client routes work.
 * A missing file under /assets/ is not a route: it is a build file this deploy does
 * not have (a page from the previous build asking for its old chunk). Answering it
 * with the page makes the browser refuse an HTML "script" and the page stays blank.
 */
describe("SPA catch-all and /assets/", () => {
  it("answers a missing /assets/ file with 404, not the page", async () => {
    const res = await SELF.fetch("http://localhost/assets/index-NotInThisBuild.js");
    expect(res.status).toBe(404);
    expect(res.headers.get("Content-Type") ?? "").not.toMatch(/text\/html/);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });

  it("still serves the page for a client route", async () => {
    const res = await SELF.fetch("http://localhost/components/weapons");
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type") ?? "").toMatch(/text\/html/);
  });
});
