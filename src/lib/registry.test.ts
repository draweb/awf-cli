import { describe, expect, it } from "vitest";
import { mergeLoginRegistry } from "./registry.js";

describe("mergeLoginRegistry", () => {
  it("normaliza y actualiza registryUrl", () => {
    const cfg = { version: 1 as const, registryUrl: "http://localhost:3000", defaultOrg: null };
    const out = mergeLoginRegistry(cfg, "https://registry.example/");
    expect(out.registryUrl).toBe("https://registry.example");
    expect(out.version).toBe(1);
    expect(out.defaultOrg).toBeNull();
  });
});
