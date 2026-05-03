import type { Command } from "commander";
import { readFileSync } from "fs";
import { join, resolve } from "path";
import { parseAwfAssetManifest } from "@awf/manifest-schema";
import { AwfUserError } from "../lib/errors.js";
import { apiGetArtifact, apiCreateArtifact } from "../lib/api-service.js";
import { resolveRegistryUrl } from "../lib/registry.js";
import { findWorkspaceRoot } from "../lib/workspace-root.js";
import { readWorkspace } from "../lib/workspace.js";
import { runPublishWorkflow } from "../lib/publish-workflow.js";
import { runtimeFrom } from "./util.js";
import { createLogger } from "../lib/logger.js";
import { scanForSecrets } from "../lib/pack-asset.js";
import { writeArtifactSourceState, sourceStatePath, readArtifactSourceState } from "../lib/artifact-state.js";

type PushOpts = {
  cwd?: string;
  changelog?: string;
  tag?: string;
  dryRun?: boolean;
  createIfMissing?: boolean;
  description?: string;
};

/**
 * Publica con comprobación SemVer frente al registry (flujo tipo "git push"):
 * requiere que la versión en awf.asset.json sea mayor que la última publicada.
 */
export function registerPush(program: Command): void {
  program
    .command("push")
    .description("Publica el paquete en --cwd validando SemVer contra el último release")
    .option("--cwd <dir>", "Directorio del paquete con awf.asset.json", ".")
    .requiredOption("--changelog <text>", "Notas de la versión")
    .option("--tag <tag>", "Dist-tag opcional")
    .option("--dry-run", "Validar semver + pack sin subir")
    .option("--create-if-missing", "Si el artefacto no existe en el servidor, crearlo antes del publish")
    .option("--description <text>", "Con --create-if-missing: descripción si falta en manifest")
    .action(async (opts: PushOpts, cmd: Command) => {
      const rt = runtimeFrom(cmd);
      const log = createLogger(rt);
      const cwdBase = process.cwd();
      const assetRoot = resolve(cwdBase, opts.cwd ?? ".");

      const raw = JSON.parse(readFileSync(join(assetRoot, "awf.asset.json"), "utf8")) as unknown;
      scanForSecrets(JSON.stringify(raw));
      const manifest = parseAwfAssetManifest(raw);

      const root = findWorkspaceRoot(cwdBase);
      let ws = null as ReturnType<typeof readWorkspace> | null;
      try {
        ws = root ? readWorkspace(root) : null;
      } catch {
        ws = null;
      }
      const registry = resolveRegistryUrl(ws);

      let detail = null as Awaited<ReturnType<typeof apiGetArtifact>> | null;
      try {
        detail = await apiGetArtifact(rt, registry, manifest.name);
      } catch (e) {
        if (
          opts.createIfMissing &&
          e instanceof AwfUserError &&
          (e.httpStatus === 404 || e.code === "NOT_FOUND")
        ) {
          const desc =
            (opts.description ?? manifest.description ?? "").trim() ||
            `Paquete ${manifest.name}`;
          await apiCreateArtifact(rt, registry, {
            name: manifest.name.trim(),
            type: manifest.type.trim(),
            description: desc,
            visibility: "internal",
          });
          detail = await apiGetArtifact(rt, registry, manifest.name);
          if (!rt.json) log.info(`Artefacto creado en el registry: ${manifest.name}`);
        } else if (e instanceof AwfUserError && (e.httpStatus === 404 || e.code === "NOT_FOUND")) {
          throw new AwfUserError(
            "El artefacto no existe en el servidor. Creá el registro con `awf artifact create` o usá --create-if-missing.",
            "NOT_FOUND",
            404,
          );
        } else {
          throw e;
        }
      }

      const priorState = readArtifactSourceState(assetRoot, manifest.name);
      if (priorState && priorState.registryUrl !== registry) {
        if (!rt.json) {
          log.info(
            `Aviso: el registry cambió respecto al estado local (${priorState.registryUrl} → ${registry}).`,
          );
        }
      }
      if (priorState?.lastPublishedChecksum && priorState.lastPublishedVersion === manifest.version) {
        if (!rt.json) {
          log.info(
            "Aviso: ya publicaste esta versión según state.json; si cambiaste archivos, bump de versión en awf.asset.json.",
          );
        }
      }

      const result = await runPublishWorkflow(
        rt,
        log,
        {
          cwd: opts.cwd ?? ".",
          changelog: opts.changelog ?? "",
          tag: opts.tag,
          dryRun: !!opts.dryRun,
        },
        cwdBase,
      );

      if (!result.dryRun) {
        writeArtifactSourceState(assetRoot, {
          lockfileVersion: 1,
          registryUrl: registry,
          artifactName: manifest.name,
          lastPublishedVersion: manifest.version,
          lastPublishedChecksum: result.checksumSha256,
        });
        if (!rt.json) {
          log.info(`Estado local: ${sourceStatePath(assetRoot, manifest.name)}`);
        }
      }
    });
}
