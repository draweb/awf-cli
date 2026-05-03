import { runCli } from "./cli.js";

runCli(process.argv).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
