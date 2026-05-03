import { describe, it, expect } from "vitest";
import {
  parseIdeCsv,
  BASE_SKILL_PACKAGES,
  BASE_RULE_PACKAGES,
  IDE_TARGETS,
  defaultIdeChoices,
  remapInstallPath,
} from "./init-bundles.js";

describe("init-bundles", () => {
  describe("parseIdeCsv", () => {
    it("default cursor when undefined", () => {
      expect(parseIdeCsv(undefined)).toEqual(["cursor"]);
    });

    it("default cursor when empty string", () => {
      expect(parseIdeCsv("")).toEqual(["cursor"]);
      expect(parseIdeCsv("  ")).toEqual(["cursor"]);
    });

    it("deduplicates", () => {
      expect(parseIdeCsv("cursor, cursor")).toEqual(["cursor"]);
    });

    it("parses multiple known IDEs", () => {
      const result = parseIdeCsv("cursor,claude-code,windsurf");
      expect(result).toEqual(["cursor", "claude-code", "windsurf"]);
    });

    it("ignores unknown IDEs and falls back to cursor", () => {
      expect(parseIdeCsv("vscode")).toEqual(["cursor"]);
    });

    it("keeps valid ones even if some are unknown", () => {
      const result = parseIdeCsv("cursor,unknown,gemini-cli");
      expect(result).toEqual(["cursor", "gemini-cli"]);
    });

    it("handles semicolon separator", () => {
      const result = parseIdeCsv("antigravity;windsurf");
      expect(result).toEqual(["antigravity", "windsurf"]);
    });

    it("lowercases input", () => {
      expect(parseIdeCsv("Cursor,Claude-Code")).toEqual(["cursor", "claude-code"]);
    });
  });

  describe("IDE_TARGETS", () => {
    it("has 5 IDE entries", () => {
      expect(Object.keys(IDE_TARGETS)).toHaveLength(5);
    });

    it("includes all expected IDEs", () => {
      const keys = Object.keys(IDE_TARGETS);
      expect(keys).toContain("cursor");
      expect(keys).toContain("antigravity");
      expect(keys).toContain("claude-code");
      expect(keys).toContain("gemini-cli");
      expect(keys).toContain("windsurf");
    });
  });

  describe("defaultIdeChoices", () => {
    it("has 5 entries matching IDE_TARGETS", () => {
      expect(defaultIdeChoices).toHaveLength(5);
      const values = defaultIdeChoices.map((c) => c.value);
      expect(values).toContain("cursor");
      expect(values).toContain("antigravity");
      expect(values).toContain("claude-code");
      expect(values).toContain("gemini-cli");
      expect(values).toContain("windsurf");
    });
  });

  describe("remapInstallPath", () => {
    it("cursor -> no change", () => {
      expect(remapInstallPath(".cursor/skills/foo/SKILL.md", "cursor")).toBe(
        ".cursor/skills/foo/SKILL.md",
      );
      expect(remapInstallPath(".cursor/rules/bar.mdc", "cursor")).toBe(".cursor/rules/bar.mdc");
    });

    it("cursor skills -> claude-code skills", () => {
      expect(remapInstallPath(".cursor/skills/foo/SKILL.md", "claude-code")).toBe(
        ".claude/skills/foo/SKILL.md",
      );
    });

    it("cursor rules .mdc -> claude-code .md", () => {
      expect(remapInstallPath(".cursor/rules/bar.mdc", "claude-code")).toBe(
        ".claude/rules/bar.md",
      );
    });

    it("cursor rules .mdc -> windsurf .md", () => {
      expect(remapInstallPath(".cursor/rules/bar.mdc", "windsurf")).toBe(
        ".windsurf/rules/bar.md",
      );
    });

    it("cursor skills -> gemini-cli skills", () => {
      expect(remapInstallPath(".cursor/skills/awf-contract/SKILL.md", "gemini-cli")).toBe(
        ".gemini/skills/awf-contract/SKILL.md",
      );
    });

    it("cursor skills -> antigravity skills", () => {
      expect(remapInstallPath(".cursor/skills/awf-contract/SKILL.md", "antigravity")).toBe(
        ".agents/skills/awf-contract/SKILL.md",
      );
    });

    it("cursor rules -> antigravity rules with .md", () => {
      expect(remapInstallPath(".cursor/rules/foo.mdc", "antigravity")).toBe(
        ".agent/rules/foo.md",
      );
    });

    it("non-.mdc files keep extension on non-cursor IDEs", () => {
      expect(remapInstallPath(".cursor/skills/x/SKILL.md", "windsurf")).toBe(
        ".windsurf/rules/x/SKILL.md",
      );
    });
  });

  describe("base packages", () => {
    it("skills list includes expected entries", () => {
      expect(BASE_SKILL_PACKAGES).toContain("@awf/skill-contract");
      expect(BASE_SKILL_PACKAGES).toContain("@awf/skill-cli-doctor");
      expect(BASE_SKILL_PACKAGES).toContain("@awf/skill-publish-flow");
      expect(BASE_SKILL_PACKAGES).toContain("@awf/skill-manifest");
      expect(BASE_SKILL_PACKAGES).toContain("@awf/skill-pat-lifecycle");
    });

    it("rules list includes expected entries", () => {
      expect(BASE_RULE_PACKAGES).toContain("@awf/rule-secrets-policy");
      expect(BASE_RULE_PACKAGES).toContain("@awf/rule-validate-implementation");
    });
  });
});
