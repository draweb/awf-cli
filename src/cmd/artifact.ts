import type { Command } from "commander";
import { readFileSync } from "fs";
import { join, resolve } from "path";
import { parseAwfAssetManifest } from "@awf/manifest-schema";
import { AwfUserError } from "../lib/errors.js";
import {
  apiCreateArtifact,
  apiGetArtifact,
  apiGetArtifactVersion,
} from "../lib/api-service.js";
import { resolveRegistryUrl } from "../lib/registry.js";
import { findWorkspaceRoot } from "../lib/workspace-root.js";
import { readWorkspace } from "../lib/workspace.js";
import { runPublishWorkflow } from "../lib/publish-workflow.js";
import { runtimeFrom } from "./util.js";
import { createLogger } from "../lib/logger.js";
import { packAssetToTarball } from "../lib/pack-asset.js";
import { scanForSecrets } from "../lib/pack-asset.js";
import { manifestsJsonEquivalent } from "../lib/json-canonical.js";
import { mkdtempSync, unlinkSync } from "fs";
import { tmpdir } from "os";

type CreateOpts = {
  type: string;
  description: string;
  visibility?: string;
};

export function registerArtifact(program: Command): void {
  const art = program
    .command("artifact")
    .description("Gestión de artefactos (crear en registry, publish alias, estado vs remoto)");

  art
    .command("create")
    .description("Crea el registro del artefacto en el servidor (antes del primer publish)")
    .argument("<name>", "Nombre único (ej. @awf/mi-skill)")
    .requiredOption("--type <type>", "Tipo kebab API (skill, command, cursor-rule, cursor-hook, agent, …)")
    .requiredOption("--description <text>", "Descripción")
    .option("--visibility <v>", "private | internal | public", "internal")
    .action(async (name: string, opts: CreateOpts, cmd: Command) => {
      const rt = runtimeFrom(cmd);
      const log = createLogger(rt);
      const root = findWorkspaceRoot(process.cwd());
      let ws = null as ReturnType<typeof readWorkspace> | null;
      try {
        ws = root ? readWorkspace(root) : null;
      } catch {
        ws = null;
      }
      const registry = resolveRegistryUrl(ws);
      const vis = opts.visibility ?? "internal";
      if (!["private", "internal", "public"].includes(vis)) {
        throw new AwfUserError("visibility debe ser private, internal o public.", "VALIDATION_ERROR");
      }
      const res = await apiCreateArtifact(rt, registry, {
        name: name.trim(),
        type: opts.type.trim(),
        description: opts.description.trim(),
        visibility: vis as "private" | "internal" | "public",
      });
      if (!rt.json) log.info(`Artefacto creado: ${res.artifact.name} (${res.artifact.type})`);
      log.jsonPayload(true, { artifact: res.artifact });
    });

  art
    .command("publish")
    .description("Alias de awf publish — mismo multipart /changelog")
    .option("--cwd <dir>", "Directorio del paquete con awf.asset.json", ".")
    .requiredOption("--changelog <text>", "Notas de la versión")
    .option("--tag <tag>", "Dist-tag opcional")
    .option("--dry-run", "Validar y empaquetar sin subir")
    .option("--force", "Omitir validación SemVer vs última publicada (avanzado)")
    .action(async (opts: PublishAliasOpts, cmd: Command) => {
      const rt = runtimeFrom(cmd);
      const log = createLogger(rt);
      await runPublishWorkflow(
        rt,
        log,
        { ...opts, skipSemverValidation: !!opts.force },
        process.cwd(),
      );
    });

  art
    .command("status")
    .description("Empaqueta local y compara checksum con la versión publicada del mismo número")
    .option("--cwd <dir>", "Directorio del paquete", ".")
    .action(async (opts: { cwd?: string }, cmd: Command) => {
      const rt = runtimeFrom(cmd);
      const log = createLogger(rt);
      const assetRoot = resolve(process.cwd(), opts.cwd ?? ".");
      const raw = JSON.parse(readFileSync(join(assetRoot, "awf.asset.json"), "utf8")) as unknown;
      scanForSecrets(JSON.stringify(raw));
      const manifest = parseAwfAssetManifest(raw);

      const tmp = mkdtempSync(join(tmpdir(), "awf-st-"));
      const tgzPath = join(tmp, "pkg.tgz");
      try {
        const packed = await packAssetToTarball(assetRoot, manifest, tgzPath);
        unlinkSync(tgzPath);

        const root = findWorkspaceRoot(process.cwd());
        let ws = null as ReturnType<typeof readWorkspace> | null;
        try {
          ws = root ? readWorkspace(root) : null;
        } catch {
          ws = null;
        }
        const registry = resolveRegistryUrl(ws);

        let remoteChecksum: string | null = null;
        let remoteExists = false;
        try {
          const remote = await apiGetArtifactVersion(rt, registry, manifest.name, manifest.version);
          remoteExists = true;
          remoteChecksum = remote.version.checksumSha256;
        } catch (e) {
          if (e instanceof AwfUserError && (e.httpStatus === 404 || e.code === "NOT_FOUND")) {
            remoteExists = false;
          } else {
            throw e;
          }
        }

        const localSha = packed.checksumSha256;
        const match = remoteExists && remoteChecksum === localSha;

        const payload = {
          artifactName: manifest.name,
          version: manifest.version,
          localChecksumSha256: localSha,
          remotePublished: remoteExists,
          remoteChecksumSha256: remoteChecksum,
          match,
          summary: !remoteExists
            ? "sin_publicar"
            : match
              ? "igual_al_registry"
              : "distinto_al_registry",
        };

        if (!rt.json) {
          if (!remoteExists) {
            log.info(
              `Versión ${manifest.version} no existe en el registry (checksum local ${localSha.slice(0, 12)}…).`,
            );
          } else if (match) {
            log.info("Paquete local coincide con el tarball publicado para esta versión.");
          } else {
            log.info(
              `Diferencia: local ${localSha.slice(0, 12)}… vs remoto ${remoteChecksum!.slice(0, 12)}…`,
            );
          }
        }
        log.jsonPayload(true, payload);
      } finally {
        try {
          unlinkSync(tgzPath);
        } catch {
          /* ignore */
        }
      }
    });

  art
    .command("diff")
    .description("Resumen de diferencias local vs versión publicada (checksum + tipo de cambio)")
    .option("--cwd <dir>", "Directorio del paquete", ".")
    .action(async (opts: { cwd?: string }, cmd: Command) => {
      const rt = runtimeFrom(cmd);
      const log = createLogger(rt);
      const assetRoot = resolve(process.cwd(), opts.cwd ?? ".");
      const raw = JSON.parse(readFileSync(join(assetRoot, "awf.asset.json"), "utf8")) as unknown;
      scanForSecrets(JSON.stringify(raw));
      const manifest = parseAwfAssetManifest(raw);

      const tmp = mkdtempSync(join(tmpdir(), "awf-df-"));
      const tgzPath = join(tmp, "pkg.tgz");
      try {
        const localPacked = await packAssetToTarball(assetRoot, manifest, tgzPath);
        unlinkSync(tgzPath);

        const root = findWorkspaceRoot(process.cwd());
        let ws = null as ReturnType<typeof readWorkspace> | null;
        try {
          ws = root ? readWorkspace(root) : null;
        } catch {
          ws = null;
        }
        const registry = resolveRegistryUrl(ws);

        try {
          const remote = await apiGetArtifactVersion(rt, registry, manifest.name, manifest.version);
          const localSha = localPacked.checksumSha256;
          const remoteSha = remote.version.checksumSha256;
          const manifestRemote = remote.version.manifest;

          const manifestEqual = manifestsJsonEquivalent(manifest, manifestRemote);
          const payload = {
            artifactName: manifest.name,
            version: manifest.version,
            checksum: { local: localSha, remote: remoteSha, identical: localSha === remoteSha },
            manifestJsonEqual: manifestEqual,
          };

          if (!rt.json) {
            log.info(`${manifest.name}@${manifest.version}`);
            log.info(`checksum local:  ${localSha}`);
            log.info(`checksum remoto: ${remoteSha}`);
            log.info(manifestEqual ? "Manifest JSON idéntico al almacenado." : "Manifest JSON distinto al publicado.");
          }
          log.jsonPayload(true, payload);
        } catch (e) {
          if (e instanceof AwfUserError && (e.httpStatus === 404 || e.code === "NOT_FOUND")) {
            if (!rt.json) log.info("No hay versión publicada con ese número; comparación imposible.");
            log.jsonPayload(true, { artifactName: manifest.name, version: manifest.version, remotePublished: false });
            return;
          }
          throw e;
        }
      } finally {
        try {
          unlinkSync(tgzPath);
        } catch {
          /* ignore */
        }
      }
    });
}

type PublishAliasOpts = {
  cwd?: string;
  changelog?: string;
  tag?: string;
  dryRun?: boolean;
  force?: boolean;
};
