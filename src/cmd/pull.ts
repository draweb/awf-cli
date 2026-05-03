import type { Command } from "commander";
import { resolveRegistryUrl } from "../lib/registry.js";
import { findWorkspaceRoot } from "../lib/workspace-root.js";
import { readWorkspace } from "../lib/workspace.js";
import { installWorkflow } from "../lib/install-artifact.js";
import { runtimeFrom, rootOpts } from "./util.js";
import { createLogger } from "../lib/logger.js";
import { AwfUserError } from "../lib/errors.js";

type PullOpts = {
  dryRun?: boolean;
  yes?: boolean;
  runScripts?: boolean;
};

/**
 * Alias orientativo de `awf update` sin nombre de paquete: actualiza todos los instalados al último compatible.
 */
export function registerPull(program: Command): void {
  program
    .command("pull")
    .description("Actualiza todos los artefactos instalados (equivalente a `awf update` sin argumento)")
    .option("--dry-run", "Sin escribir")
    .option("-y, --yes", "Sin prompts")
    .option("--run-scripts", "Ejecutar postinstall")
    .action(async (opts: PullOpts, cmd: Command) => {
      const rt = runtimeFrom(cmd);
      const log = createLogger(rt);
      const yes = !!opts.yes || process.env.AWF_YES === "1";
      const json = rootOpts(cmd).json;
      const root = findWorkspaceRoot(process.cwd());
      if (!root) throw new AwfUserError("No hay workspace.", "NO_WORKSPACE");
      const ws = readWorkspace(root);
      const registry = resolveRegistryUrl(ws);

      const targets = Object.keys(ws.installed);
      if (!targets.length) {
        log.info("No hay paquetes instalados.");
        if (json) log.jsonPayload(true, { results: [] });
        return;
      }

      const results: Record<string, unknown>[] = [];
      for (const name of targets) {
        const r = await installWorkflow(
          rt,
          log,
          {
            dryRun: !!opts.dryRun,
            yes,
            runScripts: !!opts.runScripts,
            json,
          },
          root,
          registry,
          name,
          { mode: "latest" },
        );
        results.push(r);
      }

      if (json) {
        log.jsonPayload(true, { results });
      }
    });
}
