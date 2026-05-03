import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "fs";
import { join, resolve } from "path";
import { BASE_SKILL_PACKAGES, BASE_RULE_PACKAGES } from "./init-bundles.js";

const REGISTRY_ARTIFACTS = resolve(__dirname, "../../../../packages/registry-artifacts");

function nameToDir(name: string): string {
  const bare = name.replace(/^@awf\//, "");
  if (bare.startsWith("skill-")) return join(REGISTRY_ARTIFACTS, "skills", bare);
  if (bare.startsWith("rule-")) {
    const ruleDir = bare.replace(/^rule-/, "awf-");
    return join(REGISTRY_ARTIFACTS, "rules", ruleDir);
  }
  return join(REGISTRY_ARTIFACTS, bare);
}

describe("bundle integrity: BASE_SKILL_PACKAGES", () => {
  for (const name of BASE_SKILL_PACKAGES) {
    describe(name, () => {
      const dir = nameToDir(name);

      it("directory exists", () => {
        expect(existsSync(dir)).toBe(true);
      });

      it("has awf.asset.json", () => {
        const manifestPath = join(dir, "awf.asset.json");
        expect(existsSync(manifestPath)).toBe(true);
      });

      it("manifest name matches package name", () => {
        const manifestPath = join(dir, "awf.asset.json");
        const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as { name: string };
        expect(manifest.name).toBe(name);
      });

      it("install.files[0].from file exists", () => {
        const manifestPath = join(dir, "awf.asset.json");
        const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
          install?: { files?: Array<{ from: string }> };
        };
        const fromFile = manifest.install?.files?.[0]?.from;
        expect(fromFile).toBeTruthy();
        expect(existsSync(join(dir, fromFile!))).toBe(true);
      });
    });
  }
});

describe("bundle integrity: BASE_RULE_PACKAGES", () => {
  for (const name of BASE_RULE_PACKAGES) {
    describe(name, () => {
      const dir = nameToDir(name);

      it("directory exists", () => {
        expect(existsSync(dir)).toBe(true);
      });

      it("has awf.asset.json", () => {
        const manifestPath = join(dir, "awf.asset.json");
        expect(existsSync(manifestPath)).toBe(true);
      });

      it("manifest name matches package name", () => {
        const manifestPath = join(dir, "awf.asset.json");
        const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as { name: string };
        expect(manifest.name).toBe(name);
      });

      it("install.files[0].from file exists", () => {
        const manifestPath = join(dir, "awf.asset.json");
        const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
          install?: { files?: Array<{ from: string }> };
        };
        const fromFile = manifest.install?.files?.[0]?.from;
        expect(fromFile).toBeTruthy();
        expect(existsSync(join(dir, fromFile!))).toBe(true);
      });
    });
  }
});
