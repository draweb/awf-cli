import { mkdirSync, writeFileSync, rmSync, mkdtempSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { describe, expect, it, afterEach } from "vitest";
import { findWorkspaceRoot } from "./workspace-root.js";

describe("findWorkspaceRoot", () => {
  let dir: string;
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it("encuentra awf.workspace.json en ancestro", () => {
    dir = mkdtempSync(join(tmpdir(), "awf-ws-"));
    const proj = join(dir, "apps", "web");
    mkdirSync(proj, { recursive: true });
    writeFileSync(
      join(dir, "awf.workspace.json"),
      '{"name":"x","registry":"http://localhost:3000","installed":{}}',
    );
    const root = findWorkspaceRoot(proj);
    expect(root).toBe(dir);
  });
});
