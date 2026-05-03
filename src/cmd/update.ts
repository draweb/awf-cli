import type { Command } from "commander";
import { resolveRegistryUrl } from "../lib/registry.js";
import { findWorkspaceRoot } from "../lib/workspace-root.js";
import { readWorkspace } from "../lib/workspace.js";
import { parsePackageSpec } from "../lib/parse-package-spec.js";
import { installWorkflow } from "../lib/install-artifact.js";
import { runtimeFrom, rootOpts } from "./util.js";
import { createLogger } from "../lib/logger.js";
import { AwfUserError } from "../lib/errors.js";

type UpdateOpts = {
  dryRun?: boolean;
  yes?: boolean;
  runScripts?: boolean;
};

export function registerUpdate(program: Command): void {
  program
    .command("update")
    .description("Actualiza uno o todos los paquetes instalados al último compatible")
    .argument("[pkg]", "Opcional: @scope/name (si falta, actualiza todos)")
    .option("--dry-run", "Sin escribir")
    .option("-y, --yes", "Sin prompts")
    .option("--run-scripts", "Ejecutar postinstall")
    .action(async (pkgArg: string | undefined, opts: UpdateOpts, cmd: Command) => {
      const rt = runtimeFrom(cmd);
      const log = createLogger(rt);
      const yes = !!opts.yes || process.env.AWF_YES === "1";
      const json = rootOpts(cmd).json;
      const root = findWorkspaceRoot(process.cwd());
      if (!root) throw new AwfUserError("No hay workspace.", "NO_WORKSPACE");
      const ws = readWorkspace(root);
      const registry = resolveRegistryUrl(ws);

      const targets = pkgArg
        ? [parsePackageSpec(pkgArg).name]
        : Object.keys(ws.installed);

      if (!targets.length) {
        log.info("No hay paquetes instalados.");
        if (json) log.jsonPayload(true, { results: [] });
        return;
      }

      const results: Record<string, unknown>[] = [];
      for (const name of targets) {
        if (!ws.installed[name]) {
          throw new AwfUserError(`No instalado: ${name}`, "NOT_INSTALLED");
        }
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
