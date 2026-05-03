import type { Command } from "commander";
import { existsSync } from "fs";
import { join } from "path";
import { resolveRegistryUrl } from "../lib/registry.js";
import { findWorkspaceRoot } from "../lib/workspace-root.js";
import { readWorkspace } from "../lib/workspace.js";
import { readLockfile } from "../lib/lockfile.js";
import { apiHealth } from "../lib/api-service.js";
import { runtimeFrom } from "./util.js";
import { createLogger } from "../lib/logger.js";
import { EXIT_ERROR, EXIT_OK } from "../lib/exit-codes.js";

export function registerDoctor(program: Command): void {
  program
    .command("doctor")
    .description("Diagnóstico del workspace y opcionalmente del registry")
    .option("--online", "Consultar GET /api/v1/health")
    .action(async (opts: { online?: boolean }, cmd: Command) => {
      const rt = runtimeFrom(cmd);
      const log = createLogger(rt);
      let errCount = 0;

      const root = findWorkspaceRoot(process.cwd());

      if (!root) {
        if (opts.online) {
          const reg = resolveRegistryUrl(null);
          try {
            const h = await apiHealth(reg);
            log.info(`Registry (${reg}) health: ${JSON.stringify(h)}`);
            if (rt.json) log.jsonPayload(true, { mode: "online_only", health: h });
            process.exitCode = EXIT_OK;
            return;
          } catch {
            log.warn("No se pudo contactar /health (definí AWF_REGISTRY_URL o ~/.awf/config.json).");
            errCount++;
            if (rt.json) log.jsonPayload(false, { problems: ["health_unreachable"], registry: reg });
            process.exitCode = EXIT_ERROR;
            return;
          }
        }
        log.error("No se encontró awf.workspace.json hacia arriba desde cwd.");
        errCount++;
        if (rt.json) log.jsonPayload(false, { problems: ["no_workspace"] });
        process.exitCode = errCount > 0 ? EXIT_ERROR : EXIT_OK;
        return;
      }

      let ws: ReturnType<typeof readWorkspace>;
      try {
        ws = readWorkspace(root);
      } catch (e) {
        log.error(`awf.workspace.json inválido: ${e}`);
        errCount++;
        if (rt.json) log.jsonPayload(false, { problems: ["invalid_workspace"] });
        process.exitCode = EXIT_ERROR;
        return;
      }

      for (const k of Object.keys(ws.installed)) {
        const v = ws.installed[k]!;
        const lock = readLockfile(root);
        const le = lock?.artifacts[k];
        if (!le) {
          log.warn(`Falta entrada en awf.lock.json para ${k}@${v}`);
          errCount++;
        } else if (le.version !== v) {
          log.warn(`Lock distinto a workspace para ${k}: lock ${le.version} vs workspace ${v}`);
          errCount++;
        }
      }

      const cursorRules = join(root, ".cursor", "rules");
      if (!existsSync(cursorRules)) {
        log.warn("No existe .cursor/rules (puede ser normal en proyectos nuevos).");
      }

      if (opts.online) {
        const reg = resolveRegistryUrl(ws);
        try {
          const h = await apiHealth(reg);
          log.info(`Registry health: ${JSON.stringify(h)}`);
        } catch {
          log.warn("No se pudo contactar /health (red o URL).");
          errCount++;
        }
      }

      if (!errCount) log.info("Doctor: sin problemas detectados.");
      else log.error(`Doctor: ${errCount} problema(s).`);

      if (rt.json) {
        log.jsonPayload(errCount === 0, { problemCount: errCount });
      }
      process.exitCode = errCount > 0 ? EXIT_ERROR : EXIT_OK;
    });
}
