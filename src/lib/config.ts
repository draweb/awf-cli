import { mkdirSync, readFileSync, writeFileSync, existsSync } from "fs";
import { z } from "zod";
import { getAwfGlobalDir, getGlobalConfigPath } from "./paths.js";

const globalConfigSchema = z.object({
  version: z.literal(1),
  registryUrl: z.string().url(),
  defaultOrg: z.string().nullable().optional(),
});

export type GlobalConfig = z.infer<typeof globalConfigSchema>;

const DEFAULT_REGISTRY = "http://localhost:3000";

export function defaultGlobalConfig(): GlobalConfig {
  return {
    version: 1,
    registryUrl: process.env.AWF_REGISTRY_URL ?? DEFAULT_REGISTRY,
    defaultOrg: null,
  };
}

export function readGlobalConfig(): GlobalConfig {
  const path = getGlobalConfigPath();
  if (!existsSync(path)) {
    return defaultGlobalConfig();
  }
  try {
    const raw = readFileSync(path, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    const r = globalConfigSchema.safeParse(parsed);
    if (!r.success) return defaultGlobalConfig();
    return r.data;
  } catch {
    return defaultGlobalConfig();
  }
}

export function writeGlobalConfig(config: GlobalConfig): void {
  mkdirSync(getAwfGlobalDir(), { recursive: true });
  const serialized = `${JSON.stringify(config, Object.keys(config).sort(), 2)}\n`;
  writeFileSync(getGlobalConfigPath(), serialized, "utf8");
}
