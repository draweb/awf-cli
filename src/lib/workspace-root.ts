import { existsSync } from "fs";
import { resolve, dirname } from "path";

const WORKSPACE_FILE = "awf.workspace.json";
const MAX_DEPTH = 40;

/** Sube desde startDir hasta encontrar awf.workspace.json (prioridad) o límite de profundidad. */
export function findWorkspaceRoot(startDir: string): string | null {
  let dir = resolve(startDir);
  for (let i = 0; i < MAX_DEPTH; i++) {
    if (existsSync(resolve(dir, WORKSPACE_FILE))) return dir;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}
