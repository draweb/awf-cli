import { Command } from "commander";
import { registerLogin } from "./cmd/login.js";
import { registerLogout } from "./cmd/logout.js";
import { registerWhoami } from "./cmd/whoami.js";
import { registerPack } from "./cmd/pack.js";
import { registerPublish } from "./cmd/publish.js";
import { registerInstall } from "./cmd/install.js";
import { registerInit } from "./cmd/init.js";
import { registerSearch } from "./cmd/search.js";
import { registerRemove } from "./cmd/remove.js";
import { registerOutdated } from "./cmd/outdated.js";
import { registerUpdate } from "./cmd/update.js";
import { registerDoctor } from "./cmd/doctor.js";
import { registerAsset } from "./cmd/asset.js";
import { registerWorkspace } from "./cmd/workspace.js";
import { registerArtifact } from "./cmd/artifact.js";
import { registerPull } from "./cmd/pull.js";
import { registerPush } from "./cmd/push.js";
import { readCliVersion } from "./lib/version.js";
import { handleCliError } from "./cmd/util.js";
import { createRuntime } from "./runtime.js";
import { EXIT_ERROR } from "./lib/exit-codes.js";

export async function runCli(argv: string[]): Promise<void> {
  const program = new Command();
  program
    .name("awf")
    .description("Agent Workspace Factory — CLI")
    .version(readCliVersion(), "-V, --version", "Versión del paquete awf")
    .option("--json", "Salida JSON para CI");

  registerLogin(program);
  registerLogout(program);
  registerWhoami(program);
  registerPack(program);
  registerPublish(program);
  registerInstall(program);
  registerInit(program);
  registerSearch(program);
  registerRemove(program);
  registerOutdated(program);
  registerUpdate(program);
  registerDoctor(program);
  registerAsset(program);
  registerWorkspace(program);
  registerArtifact(program);
  registerPull(program);
  registerPush(program);

  try {
    await program.parseAsync(argv);
  } catch (e) {
    const rt = createRuntime(argv.includes("--json"));
    const code = handleCliError(rt, e);
    process.exitCode = code ?? EXIT_ERROR;
  }
}
