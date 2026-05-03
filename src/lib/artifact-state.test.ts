import { describe, expect, it } from "vitest";
import { mkdirSync, rmSync, writeFileSync } from "fs";
import { join } from "path";
import { mkdtempSync } from "fs";
import { tmpdir } from "os";
import {
  readArtifactSourceState,
  writeArtifactSourceState,
  sourceStatePath,
} from "./artifact-state.js";

describe("artifact-state", () => {
  it("write/read roundtrip", () => {
    const root = mkdtempSync(join(tmpdir(), "awf-state-"));
    try {
      const state = {
        lockfileVersion: 1 as const,
        registryUrl: "http://localhost:3000",
        artifactName: "@scope/pkg",
        lastPublishedVersion: "1.0.0",
        lastPublishedChecksum: "abc",
      };
      writeArtifactSourceState(root, state);
      const path = sourceStatePath(root, "@scope/pkg");
      expect(path).toContain(".awf");
      expect(readArtifactSourceState(root, "@scope/pkg")).toEqual(state);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("readArtifactSourceState devuelve null si falta archivo", () => {
    const root = mkdtempSync(join(tmpdir(), "awf-state-"));
    try {
      mkdirSync(join(root, ".awf"), { recursive: true });
      expect(readArtifactSourceState(root, "@x/y")).toBeNull();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("invalid json returns null", () => {
    const root = mkdtempSync(join(tmpdir(), "awf-state-"));
    try {
      const dir = join(root, ".awf", "source", "@scope_pkg");
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, "state.json"), "{", "utf8");
      expect(readArtifactSourceState(root, "@scope/pkg")).toBeNull();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
