import { homedir } from "os";
import { join } from "path";

export function getAwfGlobalDir(): string {
  return join(homedir(), ".awf");
}

export function getGlobalConfigPath(): string {
  return join(getAwfGlobalDir(), "config.json");
}

export function getTokenPath(): string {
  return join(getAwfGlobalDir(), "token");
}
