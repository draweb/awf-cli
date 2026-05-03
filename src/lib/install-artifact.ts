import { createHash } from "crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import prompts from "prompts";
import { parseAwfAssetManifest } from "@awf/manifest-schema";
import type { AwfAssetManifest } from "@awf/manifest-schema";
import { readCliVersion } from "./version.js";
import { readWorkspace, writeWorkspace } from "./workspace.js";
import { emptyLockfile, readLockfile, writeLockfileAtomic } from "./lockfile.js";
import {
  apiDownloadTarball,
  apiPostInstallEvent,
  apiResolve,
} from "./api-service.js";
import { extractTarball, packageRoot } from "./extract-tarball.js";
import { applyManifestToWorkspace, buildInstallPlan } from "./apply-install.js";
import { runPostinstallScript } from "./postinstall-script.js";
import type { CliRuntime } from "../runtime.js";
import type { ResolvedSpec } from "./parse-package-spec.js";
import { AwfUserError } from "./errors.js";

export type LoggerLike = {
  info(msg: string): void;
};

export function hashWorkspacePath(p: string): string {
  return createHash("sha256").update(p).digest("hex").slice(0, 48);
}

export function wouldConflict(workspaceRoot: string, manifest: AwfAssetManifest): string[] {
  const conflicts: string[] = [];
  const files = manifest.install?.files ?? [];
  for (const f of files) {
    if (f.merge) continue;
    const dest = join(workspaceRoot, ...f.to.split(/[/\\]/).filter(Boolean));
    if (existsSync(dest)) conflicts.push(f.to);
  }
  return conflicts;
}

export type InstallWorkflowOpts = {
  dryRun: boolean;
  yes: boolean;
  runScripts: boolean;
  json: boolean;
};

export type InstallWorkflowResult = Record<string, unknown>;

export async function installWorkflow(
  rt: CliRuntime,
  log: LoggerLike,
  opts: InstallWorkflowOpts,
  root: string,
  registry: string,
  artifactName: string,
  spec: ResolvedSpec,
): Promise<InstallWorkflowResult> {
  const ws = readWorkspace(root);
  const resolved = await apiResolve(rt, registry, artifactName, spec);

  if (resolved.deprecated && !opts.json) {
    log.info(
      `Aviso: ${artifactName}@${resolved.version} está marcado como deprecated en el registry.`,
    );
  }

  const buf = await apiDownloadTarball(
    rt,
    registry,
    artifactName,
    resolved.version,
    resolved.checksumSha256,
  );

  const tmp = mkdtempSync(join(tmpdir(), "awf-ins-"));
  try {
    const tgzPath = join(tmp, "dl.tgz");
    writeFileSync(tgzPath, buf);
    await extractTarball(tgzPath, tmp);

    const manifestRaw = JSON.parse(
      readFileSync(join(packageRoot(tmp), "awf.asset.json"), "utf8"),
    ) as unknown;
    const manifest = parseAwfAssetManifest(manifestRaw);

    const plan = buildInstallPlan(manifest);
    if (!opts.json) {
      log.info(`Instalando ${artifactName}@${resolved.version}`);
      for (const op of plan) {
        log.info(`  [${op.kind}] ${op.path}`);
      }
    }

    if (opts.dryRun) {
      if (!opts.json) log.info("Dry-run: no se modificaron archivos.");
      return {
        dryRun: true,
        plan,
        version: resolved.version,
        artifactName,
      };
    }

    const conflicts = wouldConflict(root, manifest);
    if (conflicts.length && !opts.yes && !opts.json) {
      const r = await prompts({
        type: "confirm",
        name: "ok",
        message: `Sobrescribir archivos existentes: ${conflicts.join(", ")} ?`,
        initial: false,
      });
      if (!r.ok) {
        throw new AwfUserError("Instalación cancelada por conflicto.", "CONFLICT");
      }
    } else if (conflicts.length && !opts.yes) {
      throw new AwfUserError(`Conflicto sin --yes: ${conflicts.join(", ")}`, "CONFLICT");
    }

    applyManifestToWorkspace(tmp, root, manifest, false);

    ws.installed[artifactName] = resolved.version;
    writeWorkspace(root, ws);

    const prev = readLockfile(root) ?? emptyLockfile();
    prev.artifacts[artifactName] = {
      version: resolved.version,
      resolved: resolved.tarballUrl,
      checksumSha256: resolved.checksumSha256,
    };
    writeLockfileAtomic(root, prev);

    await apiPostInstallEvent(rt, registry, {
      artifactName,
      version: resolved.version,
      projectName: ws.name,
      workspacePathHash: hashWorkspacePath(root),
      cliVersion: readCliVersion(),
    });

    if (opts.runScripts && manifest.scripts?.postinstall) {
      await runPostinstallScript(root, manifest.scripts.postinstall);
    }

    if (!opts.json) log.info("Instalación completada.");
    return {
      installed: artifactName,
      version: resolved.version,
    };
  } finally {
    try {
      rmSync(tmp, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
}
