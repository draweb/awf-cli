import type { Command } from "commander";
import { readFileSync } from "fs";
import { join, resolve } from "path";
import { safeParseAwfAssetManifest } from "@awf/manifest-schema";
import { apiValidateManifestRemote } from "../lib/api-service.js";
import { resolveRegistryUrl } from "../lib/registry.js";
import { findWorkspaceRoot } from "../lib/workspace-root.js";
import { readWorkspace } from "../lib/workspace.js";
import { readToken } from "../lib/auth-store.js";
import { runtimeFrom } from "./util.js";
import { createLogger } from "../lib/logger.js";
import { EXIT_OK, EXIT_VALIDATION } from "../lib/exit-codes.js";

export function registerAsset(program: Command): void {
  const asset = program.command("asset").description("Operaciones sobre awf.asset.json");

  asset
    .command("validate")
    .description("Validación local (manifest-schema) y remota si hay PAT")
    .option("--cwd <dir>", "Directorio base del asset", ".")
    .action(async (opts: { cwd?: string }, cmd: Command) => {
      const rt = runtimeFrom(cmd);
      const log = createLogger(rt);
      const assetRoot = resolve(process.cwd(), opts.cwd ?? ".");
      const raw = JSON.parse(readFileSync(join(assetRoot, "awf.asset.json"), "utf8")) as unknown;
      const local = safeParseAwfAssetManifest(raw);
      if (!local.success) {
        log.error("Manifest local inválido.");
        if (rt.json) log.jsonPayload(false, { errors: local.error.flatten() });
        process.exitCode = EXIT_VALIDATION;
        return;
      }

      let remote: unknown;
      if (readToken()) {
        const root = findWorkspaceRoot(process.cwd());
        const ws = root ? readWorkspace(root) : null;
        const registry = resolveRegistryUrl(ws);
        remote = await apiValidateManifestRemote(rt, registry, local.data);
      }

      log.info("Validación local OK.");
      if (remote) log.info(`Remoto: ${JSON.stringify(remote)}`);
      if (rt.json) log.jsonPayload(true, { local: local.data, remote });
      process.exitCode = EXIT_OK;
    });
}
