import type { Command } from "commander";
import { findWorkspaceRoot } from "../lib/workspace-root.js";
import { resolveRegistryUrl } from "../lib/registry.js";
import { readWorkspace } from "../lib/workspace.js";
import { parsePackageSpec } from "../lib/parse-package-spec.js";
import { installWorkflow } from "../lib/install-artifact.js";
import { runtimeFrom, rootOpts } from "./util.js";
import { createLogger } from "../lib/logger.js";
import { AwfUserError } from "../lib/errors.js";

type InstallOpts = {
  dryRun?: boolean;
  yes?: boolean;
  runScripts?: boolean;
};

export function registerInstall(program: Command): void {
  program
    .command("install")
    .description("Instala un artefacto desde el registry")
    .argument("<pkg>", "Ej: @scope/name o @scope/name@1.2.0")
    .option("--dry-run", "Mostrar plan sin escribir")
    .option("-y, --yes", "Sin prompts (CI)", false)
    .option("--run-scripts", "Ejecutar scripts.postinstall del manifest", false)
    .action(async (pkgArg: string, opts: InstallOpts, cmd: Command) => {
      const rt = runtimeFrom(cmd);
      const log = createLogger(rt);
      const yes = !!opts.yes || process.env.AWF_YES === "1";

      const root = findWorkspaceRoot(process.cwd());
      if (!root) {
        throw new AwfUserError(
          "No hay awf.workspace.json; ejecutá `awf init` en la raíz del proyecto.",
          "NO_WORKSPACE",
        );
      }

      const ws = readWorkspace(root);
      const registry = resolveRegistryUrl(ws);
      const { name, spec } = parsePackageSpec(pkgArg);

      const result = await installWorkflow(
        rt,
        log,
        {
          dryRun: !!opts.dryRun,
          yes,
          runScripts: !!opts.runScripts,
          json: rootOpts(cmd).json,
        },
        root,
        registry,
        name,
        spec,
      );

      if (rootOpts(cmd).json) {
        log.jsonPayload(true, result);
      }
    });
}
