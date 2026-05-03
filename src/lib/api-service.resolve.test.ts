import { afterEach, describe, expect, it, vi } from "vitest";
import { apiResolve } from "./api-service.js";
import { createRuntime } from "../runtime.js";

describe("apiResolve (contrato HTTP)", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("GET resolve con query tag y parseo JSON ok", async () => {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const u = new URL(typeof input === "string" ? input : input.toString());
      expect(u.pathname).toContain("/api/v1/artifacts/");
      expect(u.pathname).toContain("/resolve");
      expect(u.searchParams.get("tag")).toBe("beta");
      return new Response(
        JSON.stringify({
          name: "@acme/pkg",
          version: "1.0.0",
          checksumSha256: "a".repeat(64),
          tarballUrl: "https://blob.example/x.tgz",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    const rt = createRuntime(true);
    const r = await apiResolve(rt, "https://registry.example", "@acme/pkg", {
      mode: "tag",
      tag: "beta",
    });

    expect(r.name).toBe("@acme/pkg");
    expect(r.version).toBe("1.0.0");
    expect(r.checksumSha256).toHaveLength(64);
  });
});
