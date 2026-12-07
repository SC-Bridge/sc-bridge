import { describe, it, expect, beforeAll } from "vitest";
import { SELF, env } from "cloudflare:test";
import { setupTestDatabase } from "./apply-migrations";
import { createTestUser, authHeaders } from "./helpers";

describe("Health & Status", () => {
  beforeAll(async () => {
    await setupTestDatabase(env.DB);
  });

  describe("GET /api/health", () => {
    it("returns 200 with ok status", async () => {
      const res = await SELF.fetch("http://localhost/api/health");
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body).toEqual({ status: "ok" });
    });

    it("does not require authentication", async () => {
      const res = await SELF.fetch("http://localhost/api/health");
      expect(res.status).toBe(200);
    });
  });

  describe("GET /api/status", () => {
    it("returns counts when unauthenticated", async () => {
      const res = await SELF.fetch("http://localhost/api/status");
      expect(res.status).toBe(200);
      const body = (await res.json()) as Record<string, unknown>;
      expect(body).toHaveProperty("ships");
      expect(body).toHaveProperty("paints");
      expect(body).toHaveProperty("vehicles");
      expect(body.vehicles).toBe(0); // no fleet without auth
    });

    it("returns fleet count when authenticated", async () => {
      const { sessionToken } = await createTestUser(env.DB);
      const res = await SELF.fetch("http://localhost/api/status", {
        headers: await authHeaders(sessionToken),
      });
      expect(res.status).toBe(200);
      const body = (await res.json()) as Record<string, unknown>;
      // Fleet count is 0 since no ships imported, but should be a number
      expect(typeof body.vehicles).toBe("number");
    });

    it("includes sync_status and config", async () => {
      const res = await SELF.fetch("http://localhost/api/status");
      const body = (await res.json()) as Record<string, unknown>;
      expect(body).toHaveProperty("sync_status");
      expect(body).toHaveProperty("config");
      expect((body.config as Record<string, unknown>).db_driver).toBe("d1");
    });

    it("reports the deployed build id for the version-skew guard", async () => {
      const res = await SELF.fetch("http://localhost/api/status");
      const body = (await res.json()) as Record<string, unknown>;
      // vitest-pool-workers runs without the vite define, so the worker
      // falls back to "dev"; in CI-built bundles this is the commit SHA.
      expect(typeof body.build).toBe("string");
      expect((body.build as string).length).toBeGreaterThan(0);
    });
  });

  describe("API 404 fallthrough", () => {
    it("returns JSON 404 for unknown API routes", async () => {
      const res = await SELF.fetch("http://localhost/api/nonexistent");
      expect(res.status).toBe(404);
      const body = (await res.json()) as Record<string, unknown>;
      expect(body.error).toBe("Not Found");
    });
  });

  describe("Security headers", () => {
    it("sets security headers on API responses", async () => {
      const res = await SELF.fetch("http://localhost/api/health");
      expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(res.headers.get("X-Frame-Options")).toBe("DENY");
      expect(res.headers.get("Cache-Control")).toBe("no-store");
    });

    it("allows game renders from the renders origin in the CSP", async () => {
      const res = await SELF.fetch("http://localhost/api/health");
      const csp = res.headers.get("Content-Security-Policy") ?? "";
      const imgSrc = csp.split(";").map((d) => d.trim()).find((d) => d.startsWith("img-src"));
      expect(imgSrc).toContain("https://renders.scbridge.app");
    });

    // The 3D viewer fetches manifests, package JSON and GLBs from the renders
    // origin, and three.js's meshopt decoder compiles WebAssembly.
    it("lets the 3D viewer fetch models and compile the meshopt decoder", async () => {
      const res = await SELF.fetch("http://localhost/api/health");
      const directives = (res.headers.get("Content-Security-Policy") ?? "").split(";").map((d) => d.trim());
      expect(directives.find((d) => d.startsWith("connect-src"))).toContain("https://renders.scbridge.app");
      expect(directives.find((d) => d.startsWith("script-src"))).toContain("'wasm-unsafe-eval'");
      expect(directives.find((d) => d.startsWith("script-src"))).not.toContain("'unsafe-eval'");
    });
  });

  describe("Feature flags", () => {
    it("/api/status turns model3d on outside production", async () => {
      const res = await SELF.fetch("http://localhost/api/status");
      const body = (await res.json()) as { features: { model3d: boolean } };
      expect(body.features.model3d).toBe(true);
    });
  });
});
