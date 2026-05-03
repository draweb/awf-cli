import chalk from "chalk";
import type { CliRuntime } from "../runtime.js";

function useColor(): boolean {
  return process.stdout.isTTY && !process.env.NO_COLOR && !process.env.CI;
}

export type Logger = {
  info(msg: string): void;
  warn(msg: string): void;
  error(msg: string): void;
  debug(msg: string): void;
  jsonPayload(ok: boolean, data: Record<string, unknown>): void;
};

export function createLogger(rt: CliRuntime): Logger {
  return {
    info(msg: string) {
      if (rt.json) return;
      console.log(useColor() ? chalk.blue(msg) : msg);
    },
    warn(msg: string) {
      if (rt.json) return;
      console.warn(useColor() ? chalk.yellow(msg) : msg);
    },
    error(msg: string) {
      if (rt.json) return;
      console.error(useColor() ? chalk.red(msg) : msg);
    },
    debug(msg: string) {
      if (rt.json) return;
      if (process.env.DEBUG?.includes("awf")) console.error(chalk.gray(`[debug] ${msg}`));
    },
    jsonPayload(ok: boolean, data: Record<string, unknown>) {
      if (!rt.json) return;
      console.log(JSON.stringify({ ok, requestId: rt.requestId, ...data }));
    },
  };
}
