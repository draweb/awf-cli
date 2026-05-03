import type { Command } from "commander";
import { resolveRegistryUrl } from "../lib/registry.js";
import { findWorkspaceRoot } from "../lib/workspace-root.js";
import { readWorkspace } from "../lib/workspace.js";
import { apiSearch } from "../lib/api-service.js";
import { runtimeFrom } from "./util.js";
import { createLogger } from "../lib/logger.js";

type SearchOpts = {
  type?: string;
};

export function registerSearch(program: Command): void {
  program
    .command("search")
    .description("Busca artefactos en el registry")
    .argument("<query>", "Texto de búsqueda")
    .option("--type <type>", "Filtrar por tipo API")
    .action(async (query: string, opts: SearchOpts, cmd: Command) => {
      const rt = runtimeFrom(cmd);
      const log = createLogger(rt);
      const root = findWorkspaceRoot(process.cwd());
      const ws = root ? readWorkspace(root) : null;
      const registry = resolveRegistryUrl(ws);
      const data = await apiSearch(rt, registry, query, opts.type);
      if (rt.json) {
        log.jsonPayload(true, data as unknown as Record<string, unknown>);
        return;
      }
      const items = data.items as { name: string; description?: string }[];
      if (!items.length) {
        log.info("Sin resultados.");
        return;
      }
      for (const it of items) {
        log.info(`${it.name}${it.description ? ` — ${it.description}` : ""}`);
      }
    });
}
