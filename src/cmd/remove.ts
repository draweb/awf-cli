import type { Command } from "commander";
import { parsePackageSpec } from "../lib/parse-package-spec.js";
import { findWorkspaceRoot } from "../lib/workspace-root.js";
import { readWorkspace, writeWorkspace } from "../lib/workspace.js";
import { readLockfile, writeLockfileAtomic, emptyLockfile } from "../lib/lockfile.js";
import { runtimeFrom } from "./util.js";
import { createLogger } from "../lib/logger.js";
import { AwfUserError } from "../lib/errors.js";

export function registerRemove(program: Command): void {
  program
    .command("remove")
    .description("Quita un paquete del workspace y lockfile (no borra archivos del disco)")
    .argument("<pkg>", "@scope/name")
    .action((pkgArg: string, _opts, cmd: Command) => {
      const rt = runtimeFrom(cmd);
      const log = createLogger(rt);
      const root = findWorkspaceRoot(process.cwd());
      if (!root) {
        throw new AwfUserError("No hay workspace AWF.", "NO_WORKSPACE");
      }
      const { name } = parsePackageSpec(pkgArg);
      const ws = readWorkspace(root);
      if (!ws.installed[name]) {
        throw new AwfUserError(`No instalado: ${name}`, "NOT_INSTALLED");
      }
      delete ws.installed[name];
      writeWorkspace(root, ws);

      const lock = readLockfile(root) ?? emptyLockfile();
      delete lock.artifacts[name];
      writeLockfileAtomic(root, lock);

      log.info(`Quitado ${name} del workspace.`);
      log.jsonPayload(true, { removed: name });
    });
}
