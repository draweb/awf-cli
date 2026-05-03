import type { Command } from "commander";
import { basename } from "path";
import prompts from "prompts";
import { readGlobalConfig, writeGlobalConfig } from "../lib/config.js";
import { resolveRegistryUrl } from "../lib/registry.js";
import {
  ensureDotAwf,
  workspaceExists,
  writeWorkspace,
  readWorkspace,
  type WorkspaceFile,
} from "../lib/workspace.js";
import { writeLockfileAtomic, emptyLockfile } from "../lib/lockfile.js";
import { runtimeFrom, rootOpts } from "./util.js";
import { createLogger } from "../lib/logger.js";
import { detectProjectStacks } from "../lib/detect-project-stack.js";
import {
  CURRENT_INIT_TEMPLATE_VERSION,
  defaultIdeChoices,
  ensureIdeDirectories,
  installBaseBundles,
  parseIdeCsv,
} from "../lib/init-bundles.js";

type InitOpts = {
  force?: boolean;
  defaults?: boolean;
  upgradeOnly?: boolean;
  skipBundles?: boolean;
  ide?: string;
};

export function registerInit(program: Command): void {
  program
    .command("init")
    .description(
      "Crea o actualiza awf.workspace.json y .awf/; opcionalmente instala skills/rules base desde el registry",
    )
    .option("--force", "Sobrescribe workspace existente (recreate)")
    .option("-y, --defaults", "Sin prompts: nombre = carpeta actual, registry = misma resolución que login/install")
    .option("--upgrade-only", "Solo bump de plantilla base en proyecto ya inicializado (sin recrear archivo desde cero)")
    .option("--skip-bundles", "No ejecutar instalación de paquetes base (@awf/skill-*, @awf/rule-*)")
    .option("--ide <csv>", "IDEs objetivo (ej: cursor). Lista separada por coma; default cursor")
    .action(async (opts: InitOpts, cmd: Command) => {
      const rt = runtimeFrom(cmd);
      const log = createLogger(rt);
      const cwd = process.cwd();
      const json = rootOpts(cmd).json;
      const useNonInteractive = !!opts.defaults || json;
      const skipBundles = !!opts.skipBundles || process.env.AWF_INIT_SKIP_BUNDLES === "1";

      const global = readGlobalConfig();

      /** Upgrade incremental sin borrar proyecto local */
      if (workspaceExists(cwd) && opts.upgradeOnly && !opts.force) {
        const ws = readWorkspace(cwd);
        const registry = resolveRegistryUrl(ws);
        const next: WorkspaceFile = {
          ...ws,
          initTemplateVersion: CURRENT_INIT_TEMPLATE_VERSION,
        };
        writeWorkspace(cwd, next);
        ensureDotAwf(cwd);
        ensureIdeDirectories(cwd, ws.ideTargets ?? ["cursor"], ws.name);
        global.registryUrl = registry;
        writeGlobalConfig(global);

        let bundles = { ok: [] as string[], skipped: [] as { name: string; reason: string }[] };
        if (!skipBundles) {
          bundles = await installBaseBundles(rt, log, cwd, registry, {
            dryRun: false,
            yes: true,
            json,
            ideTargets: ws.ideTargets ?? ["cursor"],
          });
        }

        log.info(`Plantilla AWF actualizada (versión ${CURRENT_INIT_TEMPLATE_VERSION}).`);
        log.jsonPayload(true, { mode: "upgrade", workspace: next, bundles });
        return;
      }

      if (workspaceExists(cwd) && !opts.force) {
        throw new Error(
          "awf.workspace.json ya existe. Usá --upgrade-only para actualizar la plantilla, o --force para recrear.",
        );
      }

      const registry = resolveRegistryUrl(null);
      let projectName = basename(cwd);
      let ideTargets = parseIdeCsv(opts.ide);

      if (registry.includes("localhost") || registry.includes("127.0.0.1")) {
        log.warn(
          "Usando registry por defecto (localhost). Ejecutá awf login para configurar tu registry.",
        );
      }

      if (useNonInteractive) {
        const pn = process.env.AWF_PROJECT_NAME?.trim();
        if (pn) projectName = pn;
      } else {
        const questions: Parameters<typeof prompts>[0][] = [
          {
            type: "text",
            name: "name",
            message: "Nombre del proyecto",
            initial: projectName,
          },
        ];
        if (!opts.ide?.trim()) {
          questions.push({
            type: "multiselect",
            name: "ides",
            message: "IDEs / copilotos a preparar",
            choices: defaultIdeChoices,
            initial: [0],
          });
        }
        const r = await prompts(questions);
        projectName = (r.name as string) || projectName;
        const picked = r.ides as string[] | undefined;
        if (picked?.length && !opts.ide?.trim()) {
          ideTargets = [...new Set([...picked])];
        }
      }

      const stack = detectProjectStacks(cwd);
      const ws: WorkspaceFile = {
        name: projectName,
        stack,
        registry,
        installed: {},
        ideTargets,
        initTemplateVersion: CURRENT_INIT_TEMPLATE_VERSION,
      };
      writeWorkspace(cwd, ws);
      ensureDotAwf(cwd);
      ensureIdeDirectories(cwd, ideTargets, projectName);
      writeLockfileAtomic(cwd, emptyLockfile());

      global.registryUrl = registry;
      writeGlobalConfig(global);

      let bundles = { ok: [] as string[], skipped: [] as { name: string; reason: string }[] };
      if (!skipBundles) {
        bundles = await installBaseBundles(rt, log, cwd, registry, {
          dryRun: false,
          yes: useNonInteractive || !!opts.defaults,
          json,
          ideTargets: ws.ideTargets ?? ["cursor"],
        });
      }

      log.info(`Inicializado workspace en ${cwd}`);
      log.jsonPayload(true, { mode: "create", workspace: ws, bundles });
    });
}
