import { cpSync, existsSync, mkdirSync, readFileSync } from "fs";
import { dirname, join } from "path";
import type { AwfAssetManifest } from "@awf/manifest-schema";
import { mergeMarkdownBlocks, shallowMergeJson } from "./merge.js";
import { AwfUserError } from "./errors.js";
import { packageRoot } from "./extract-tarball.js";

export type PlanOp =
  | { kind: "create"; path: string }
  | { kind: "merge"; path: string }
  | { kind: "patch_json"; path: string };

export function buildInstallPlan(manifest: AwfAssetManifest): PlanOp[] {
  const files = manifest.install?.files ?? [];
  const ops: PlanOp[] = [];
  for (const f of files) {
    const merge = f.merge === true;
    const dest = f.to;
    if (merge && dest.endsWith(".json")) {
      ops.push({ kind: "patch_json", path: dest });
    } else if (merge) {
      ops.push({ kind: "merge", path: dest });
    } else {
      ops.push({ kind: "create", path: dest });
    }
  }
  return ops;
}

export function applyManifestToWorkspace(
  extractDir: string,
  workspaceRoot: string,
  manifest: AwfAssetManifest,
  dryRun: boolean,
): void {
  const root = packageRoot(extractDir);
  const markerId = `${manifest.name}@${manifest.version}`;
  const files = manifest.install?.files ?? [];
  if (!files.length) {
    throw new AwfUserError("El manifest no define install.files", "MANIFEST_INVALID");
  }

  for (const entry of files) {
    const src = join(root, ...entry.from.split(/[/\\]/).filter(Boolean));
    if (!existsSync(src)) {
      throw new AwfUserError(`Faltante en tarball: ${entry.from}`, "PACK_MISSING");
    }
    const destPath = join(workspaceRoot, ...entry.to.split(/[/\\]/).filter(Boolean));
    const merge = entry.merge === true;

    if (dryRun) continue;

    mkdirSync(dirname(destPath), { recursive: true });

    if (merge && entry.to.endsWith(".json")) {
      const patch = JSON.parse(readFileSync(src, "utf8")) as Record<string, unknown>;
      shallowMergeJson(destPath, patch);
      continue;
    }

    if (merge) {
      const incoming = readFileSync(src, "utf8");
      mergeMarkdownBlocks(destPath, incoming, markerId);
      continue;
    }

    cpSync(src, destPath);
  }
}
