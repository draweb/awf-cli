import type { Command } from "commander";

import { runtimeFrom } from "./util.js";

import { createLogger } from "../lib/logger.js";

import { runPublishWorkflow } from "../lib/publish-workflow.js";



type PublishOpts = {
  cwd?: string;
  changelog?: string;
  tag?: string;
  dryRun?: boolean;
  force?: boolean;
};



export function registerPublish(program: Command): void {

  program

    .command("publish")

    .description("Publica una versión multipart al registry")

    .option("--cwd <dir>", "Directorio del asset", ".")

    .requiredOption("--changelog <text>", "Notas de la versión")

    .option("--tag <tag>", "Dist-tag opcional (ej. beta)")

    .option("--dry-run", "Validar y empaquetar sin subir")
    .option(
      "--force",
      "Omitir validación de que la versión sea mayor que la última publicada (avanzado; riesgo de 409 o conflicto)",
    )
    .action(async (opts: PublishOpts, cmd: Command) => {
      const rt = runtimeFrom(cmd);
      const log = createLogger(rt);
      await runPublishWorkflow(
        rt,
        log,
        { ...opts, skipSemverValidation: !!opts.force },
        process.cwd(),
      );

    });

}


