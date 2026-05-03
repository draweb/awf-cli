import { describe, expect, it } from "vitest";
import { maxPublishedSemver, assertNewVersionAllowed } from "./artifact-version-compare.js";
import type { ArtifactVersionRecord } from "@awf/api-contract";

describe("artifact-version-compare", () => {
  it("maxPublishedSemver ignora borradores", () => {
    const rows: ArtifactVersionRecord[] = [
      { id: "a", version: "2.0.0", checksumSha256: "x", status: "draft", manifest: {} },
      { id: "b", version: "1.0.0", checksumSha256: "y", status: "published", manifest: {} },
    ];
    expect(maxPublishedSemver(rows)).toBe("1.0.0");
  });

  it("assertNewVersionAllowed permite primera versión", () => {
    expect(() => assertNewVersionAllowed("1.0.0", null)).not.toThrow();
  });

  it("assertNewVersionAllowed rechaza lte", () => {
    expect(() => assertNewVersionAllowed("1.0.0", "2.0.0")).toThrow(/mayor/);
  });

  it("assertNewVersionAllowed acepta mayor", () => {
    expect(() => assertNewVersionAllowed("2.1.0", "2.0.0")).not.toThrow();
  });
});
