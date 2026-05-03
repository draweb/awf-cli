import type { AwfWorkspaceJson } from "@awf/api-contract";
import type { CliRuntime } from "../runtime.js";
import type { Logger } from "./logger.js";
import { installWorkflow } from "./install-artifact.js";
import { parsePackageSpec } from "./parse-package-spec.js";

export type SnapshotInstallOpts = {
  dryRun: boolean;
  yes: boolean;
  json: boolean;
};

/**
 * Instala cada artefacto listado en el snapshot del registry (`name` + rango SemVer).
 */
export async function installArtifactsFromSnapshot(
  rt: CliRuntime,
  log: Logger,
  opts: SnapshotInstallOpts,
  workspaceRoot: string,
  registryBase: string,
  snapshot: AwfWorkspaceJson,
): Promise<unknown[]> {
  const results: unknown[] = [];
  for (const a of snapshot.artifacts) {
    const label = `${a.name}@${a.range}`;
    const { name, spec } = parsePackageSpec(label);
    const r = await installWorkflow(rt, log, opts, workspaceRoot, registryBase, name, spec);
    results.push(r);
  }
  return results;
}
