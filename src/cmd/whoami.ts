import type { Command } from "commander";
import { apiMe } from "../lib/api-service.js";
import { resolveRegistryUrl } from "../lib/registry.js";
import { runtimeFrom } from "./util.js";
import { createLogger } from "../lib/logger.js";

export function registerWhoami(program: Command): void {
  program
    .command("whoami")
    .description("Muestra usuario, rol y scopes (PAT) o método de auth (sesión CLI)")
    .action(async (_opts, cmd: Command) => {
      const rt = runtimeFrom(cmd);
      const log = createLogger(rt);
      const registry = resolveRegistryUrl(null);
      const me = await apiMe(rt, registry);
      if (rt.json) {
        log.jsonPayload(true, me as unknown as Record<string, unknown>);
        return;
      }
      log.info(`${me.user.email} (${me.user.role})`);
      log.info(`auth: ${me.authMethod}`);
      if (me.scopes?.length) log.info(`scopes: ${me.scopes.join(", ")}`);
    });
}
