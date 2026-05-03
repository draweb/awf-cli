import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs";
import { join } from "path";
import { z } from "zod";

const workspaceSchema = z.object({
  name: z.string(),
  stack: z.array(z.string()).optional(),
  registry: z.string().url(),
  installed: z.record(z.string(), z.string()),
  /** ID del workspace de catálogo en el registry (vínculo `awf workspace use`). */
  linkedRegistryWorkspaceId: z.string().min(1).optional(),
  /** IDEs / copilotos elegidos en `awf init` (p. ej. `cursor`). */
  ideTargets: z.array(z.string()).optional(),
  /** Versión de la plantilla base (skills/rules) para upgrades incrementales. */
  initTemplateVersion: z.number().int().nonnegative().optional(),
});

export type WorkspaceFile = z.infer<typeof workspaceSchema>;

export function readWorkspace(root: string): WorkspaceFile {
  const path = join(root, "awf.workspace.json");
  const raw = readFileSync(path, "utf8");
  const parsed = workspaceSchema.safeParse(JSON.parse(raw) as unknown);
  if (!parsed.success) {
    throw new Error(`awf.workspace.json inválido en ${path}`);
  }
  return parsed.data;
}

export function writeWorkspace(root: string, data: WorkspaceFile): void {
  const sorted: WorkspaceFile = {
    ...data,
    installed: sortRecord(data.installed),
  };
  const path = join(root, "awf.workspace.json");
  writeFileSync(path, `${JSON.stringify(sorted, null, 2)}\n`, "utf8");
}

function sortRecord<T extends Record<string, string>>(r: T): T {
  const keys = Object.keys(r).sort();
  const out = {} as T;
  for (const k of keys) {
    out[k as keyof T] = r[k]!;
  }
  return out;
}

export function ensureDotAwf(root: string): void {
  mkdirSync(join(root, ".awf"), { recursive: true });
}

export function workspaceExists(root: string): boolean {
  return existsSync(join(root, "awf.workspace.json"));
}
