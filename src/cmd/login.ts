import type { Command } from "commander";
import prompts from "prompts";
import { writeToken, clearToken } from "../lib/auth-store.js";
import { apiMe } from "../lib/api-service.js";
import { runDeviceLoginFlow } from "../lib/device-login.js";
import { persistRegistryFromLogin, resolveRegistryUrl } from "../lib/registry.js";
import { runtimeFrom, rootOpts } from "./util.js";
import { createLogger } from "../lib/logger.js";

type LoginOpts = {
  tokenStdin?: boolean;
  pat?: boolean;
  browser?: boolean;
};

async function loginWithPat(opts: LoginOpts, cmd: Command): Promise<void> {
  const rt = runtimeFrom(cmd);
  const log = createLogger(rt);
  const registry = resolveRegistryUrl(null);
  let token: string | undefined;

  if (opts.tokenStdin || process.env.AWF_TOKEN) {
    token = process.env.AWF_TOKEN?.trim();
    if (!token && opts.tokenStdin) {
      const chunks: Buffer[] = [];
      for await (const ch of process.stdin) {
        chunks.push(ch as Buffer);
      }
      token = Buffer.concat(chunks).toString("utf8").trim();
    }
  } else if (!rootOpts(cmd).json) {
    const r = await prompts({
      type: "password",
      name: "token",
      message: "Pegá tu PAT",
    });
    token = r.token as string | undefined;
  }

  if (!token) {
    throw new Error("Token requerido (prompt, AWF_TOKEN o --token-stdin con --pat)");
  }

  writeToken(token);
  try {
    await apiMe(rt, registry);
  } catch (e) {
    clearToken();
    throw e;
  }

  persistRegistryFromLogin(registry);

  log.info("Login con PAT OK.");
  log.jsonPayload(true, { registry, auth: "pat" });
}

export function registerLogin(program: Command): void {
  program
    .command("login")
    .description("Login por navegador (default) o PAT para CI (--pat)")
    .option("--pat", "Guardar un PAT (stdin, AWF_TOKEN o prompt); para pipelines")
    .option("--token-stdin", "Lee el token desde stdin (requiere --pat)")
    .option("--no-browser", "No abrir el navegador; solo mostrar la URL (login por dispositivo)")
    .action(async (opts: LoginOpts, cmd: Command) => {
      const rt = runtimeFrom(cmd);
      const log = createLogger(rt);
      const registry = resolveRegistryUrl(null);
      const json = rootOpts(cmd).json;

      if (opts.pat) {
        await loginWithPat(opts, cmd);
        return;
      }

      const { access_token } = await runDeviceLoginFlow(
        rt,
        registry,
        { noBrowser: opts.browser === false, json },
        { info: (m) => log.info(m), warn: (m) => log.warn(m) },
      );

      writeToken(access_token);
      try {
        await apiMe(rt, registry);
      } catch (e) {
        clearToken();
        throw e;
      }

      persistRegistryFromLogin(registry);

      log.info("Login OK (sesión CLI).");
      log.jsonPayload(true, { registry, auth: "cli_session" });
      if (process.env.AWF_TOKEN?.trim()) {
        log.warn("AWF_TOKEN tiene prioridad sobre ~/.awf/token al llamar a la API.");
      }
    });
}
