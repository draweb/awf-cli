import type { Command } from "commander";
import semver from "semver";
import { resolveRegistryUrl } from "../lib/registry.js";
import { findWorkspaceRoot } from "../lib/workspace-root.js";
import { readWorkspace } from "../lib/workspace.js";
import { apiResolve } from "../lib/api-service.js";
import { runtimeFrom } from "./util.js";
import { createLogger } from "../lib/logger.js";
import { AwfUserError } from "../lib/errors.js";

export function registerOutdated(program: Command): void {
  program.command("outdated").description("Lista paquetes con versión más nueva en el registry").action(async (_opts, cmd: Command) => {
    const rt = runtimeFrom(cmd);
    const log = createLogger(rt);
    const root = findWorkspaceRoot(process.cwd());
    if (!root) throw new AwfUserError("No hay workspace.", "NO_WORKSPACE");
    const ws = readWorkspace(root);
    const registry = resolveRegistryUrl(ws);
    const rows: { name: string; wanted: string; latest: string }[] = [];

    for (const name of Object.keys(ws.installed)) {
      const wanted = ws.installed[name]!;
      const latest = await apiResolve(rt, registry, name, { mode: "latest" });
      if (semver.gt(latest.version, wanted)) {
        rows.push({ name, wanted, latest: latest.version });
      }
    }

    if (rt.json) {
      log.jsonPayload(true, { outdated: rows });
      return;
    }
    if (!rows.length) {
      log.info("Todo actualizado.");
      return;
    }
    for (const r of rows) {
      log.info(`${r.name}: ${r.wanted} → ${r.latest}`);
    }
  });
}
