import type { Command } from "commander";
import type { CliRuntime } from "../runtime.js";
import { createRuntime } from "../runtime.js";
import { createLogger } from "../lib/logger.js";
import { EXIT_ERROR, EXIT_VALIDATION } from "../lib/exit-codes.js";
import { AwfUserError } from "../lib/errors.js";

export function getRootCommand(command: Command): Command {
  let c: Command = command;
  while (c.parent) {
    c = c.parent;
  }
  return c;
}

export function rootOpts(command: Command): { json: boolean } {
  const root = getRootCommand(command);
  const o = root.opts() as { json?: boolean };
  return { json: !!o.json };
}

export function runtimeFrom(command: Command): CliRuntime {
  const { json } = rootOpts(command);
  return createRuntime(json);
}

export function handleCliError(rt: CliRuntime, err: unknown): number {
  const log = createLogger(rt);
  if (err instanceof AwfUserError) {
    log.error(err.message);
    log.jsonPayload(false, { code: err.code, message: err.message, details: err.details });
    return err.code === "MANIFEST_INVALID" || err.code === "VALIDATION_ERROR"
      ? EXIT_VALIDATION
      : EXIT_ERROR;
  }
  if (err instanceof Error) {
    log.error(err.message);
    log.jsonPayload(false, { code: "CLI_ERROR", message: err.message });
    return EXIT_ERROR;
  }
  log.error(String(err));
  log.jsonPayload(false, { code: "CLI_ERROR", message: String(err) });
  return EXIT_ERROR;
}
