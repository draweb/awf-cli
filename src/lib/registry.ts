import { readGlobalConfig, writeGlobalConfig, type GlobalConfig } from "./config.js";
import { normalizeRegistryUrl } from "@awf/api-contract";
import type { WorkspaceFile } from "./workspace.js";

/**
 * Orden: AWF_REGISTRY_URL > awf.workspace.json registry > ~/.awf/config.json
 */
export function resolveRegistryUrl(workspace: WorkspaceFile | null): string {
  const env = process.env.AWF_REGISTRY_URL?.trim();
  if (env) return normalizeRegistryUrl(env);
  if (workspace?.registry) return normalizeRegistryUrl(workspace.registry);
  return normalizeRegistryUrl(readGlobalConfig().registryUrl);
}

/** Para tests: combina registry normalizado en una copia de config. */
export function mergeLoginRegistry(cfg: GlobalConfig, registry: string): GlobalConfig {
  return { ...cfg, registryUrl: normalizeRegistryUrl(registry) };
}

/** Tras login exitoso: fija `registryUrl` global al registry contra el que se validó el token. */
export function persistRegistryFromLogin(registry: string): void {
  writeGlobalConfig(mergeLoginRegistry(readGlobalConfig(), registry));
}
