import type { Command } from "commander";
import { clearToken } from "../lib/auth-store.js";
import { runtimeFrom } from "./util.js";
import { createLogger } from "../lib/logger.js";

export function registerLogout(program: Command): void {
  program.command("logout").description("Elimina el token CLI/PAT guardado localmente").action((_opts, cmd: Command) => {
    const rt = runtimeFrom(cmd);
    const log = createLogger(rt);
    clearToken();
    log.info("Credencial local eliminada (~/.awf/token).");
    log.jsonPayload(true, {});
  });
}
