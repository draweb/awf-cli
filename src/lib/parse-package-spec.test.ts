import { describe, expect, it } from "vitest";
import { parsePackageSpec } from "./parse-package-spec.js";

describe("parsePackageSpec", () => {
  it("parses scoped name sin versión como latest", () => {
    const r = parsePackageSpec("@awf/cursor-rules-nextjs");
    expect(r.name).toBe("@awf/cursor-rules-nextjs");
    expect(r.spec).toEqual({ mode: "latest" });
  });

  it("parses pin semver como range", () => {
    const r = parsePackageSpec("@awf/pkg@1.2.3");
    expect(r.spec).toEqual({ mode: "range", range: "1.2.3" });
  });

  it("parses caret como range", () => {
    const r = parsePackageSpec("@awf/pkg@^1.0.0");
    expect(r.spec).toEqual({ mode: "range", range: "^1.0.0" });
  });

  it("parses tag no semver", () => {
    const r = parsePackageSpec("@awf/pkg@beta");
    expect(r.spec).toEqual({ mode: "tag", tag: "beta" });
  });
});
