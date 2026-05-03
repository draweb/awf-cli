import { readFileSync, unlinkSync } from "fs";
import { join, resolve } from "path";
import { mkdtempSync } from "fs";
import { tmpdir } from "os";
import type { AwfAssetManifest } from "@awf/manifest-schema";
import { parseAwfAssetManifest } from "@awf/manifest-schema";
import { packAssetToTarball } from "./pack-asset.js";
import { scanForSecrets } from "./pack-asset.js";
import { apiGetArtifact, apiPublishVersion } from "./api-service.js";
import { resolveRegistryUrl } from "./registry.js";
import { AwfUserError } from "./errors.js";
import { maxPublishedSemver, assertNewVersionAllowed } from "./artifact-version-compare.js";
import { findWorkspaceRoot } from "./workspace-root.js";
import { readWorkspace } from "./workspace.js";
import type { CliRuntime } from "../runtime.js";

export type PublishWorkflowOpts = {
  cwd?: string;
  changelog?: string;
  tag?: string;
  dryRun?: boolean;
  /** Omitir validación SemVer vs registry (equivalente a `awf publish --force`) */
  skipSemverValidation?: boolean;
};

type PublishLogger = {
  info(msg: string): void;
  jsonPayload(ok: boolean, payload: Record<string, unknown>): void;
};

export type PublishWorkflowResult =
  | {
      dryRun: true;
      checksumSha256: string;
      sizeBytes: number;
      manifest: AwfAssetManifest;
    }
  | {
      dryRun: false;
      version: unknown;
      checksumSha256: string;
      manifest: AwfAssetManifest;
    };

/** Pack + opcionalmente POST multipart al registry. `cwdBase` es process.cwd() para resolver workspace. */
export async function runPublishWorkflow(
  rt: CliRuntime,
  log: PublishLogger,
  opts: PublishWorkflowOpts,
  cwdBase: string,
): Promise<PublishWorkflowResult> {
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

  if (!opts.skipSemverValidation) {
    try {
      const detail = await apiGetArtifact(rt, registry, manifest.name);
      const latest = maxPublishedSemver(detail?.versions ?? []);
      try {
        assertNewVersionAllowed(manifest.version, latest);
      } catch (e) {
        if (e instanceof AwfUserError) throw e;
        if (e instanceof Error) {
          throw new AwfUserError(e.message, "VERSION_POLICY", 400);
        }
        throw e;
      }
    } catch (e) {
      if (e instanceof AwfUserError && (e.httpStatus === 404 || e.code === "NOT_FOUND")) {
        // Primera publicación del artefacto: no hay versiones previas en servidor.
      } else {
        throw e;
      }
    }
  }

  const tmp = mkdtempSync(join(tmpdir(), "awf-pub-"));
  const tgzPath = join(tmp, "package.tgz");
  try {
    const packed = await packAssetToTarball(assetRoot, manifest, tgzPath);

    if (opts.dryRun) {
      if (!rt.json) log.info("Dry-run: validación y tarball OK; no se subió nada.");
      log.jsonPayload(true, {
        dryRun: true,
        checksumSha256: packed.checksumSha256,
        sizeBytes: packed.sizeBytes,
      });
      return {
        dryRun: true,
        checksumSha256: packed.checksumSha256,
        sizeBytes: packed.sizeBytes,
        manifest,
      };
    }

    const buf = readFileSync(tgzPath);

    const form = new FormData();
    form.set("version", manifest.version);
    form.set("changelog", opts.changelog ?? "");
    form.set(
      "manifest",
      new Blob([JSON.stringify(manifest)], { type: "application/json" }),
      "manifest.json",
    );
    form.set("tarball", new File([buf], "package.tgz", { type: "application/gzip" }));
    if (opts.tag) form.set("tag", opts.tag);

    const res = await apiPublishVersion(rt, registry, manifest.name, form);
    if (!rt.json) log.info("Publicación registrada.");
    log.jsonPayload(true, { version: res.version });
    return {
      dryRun: false,
      version: res.version,
      checksumSha256: packed.checksumSha256,
      manifest,
    };
  } finally {
    try {
      unlinkSync(tgzPath);
    } catch {
      /* ignore */
    }
  }
}
