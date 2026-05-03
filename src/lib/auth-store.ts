import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "fs";
import { chmodSync } from "fs";
import { getAwfGlobalDir, getTokenPath } from "./paths.js";

export function readToken(): string | undefined {
  const env = process.env.AWF_TOKEN?.trim();
  if (env) return env;
  const p = getTokenPath();
  if (!existsSync(p)) return undefined;
  try {
    return readFileSync(p, "utf8").trim() || undefined;
  } catch {
    return undefined;
  }
}

export function writeToken(token: string): void {
  mkdirSync(getAwfGlobalDir(), { recursive: true });
  const p = getTokenPath();
  writeFileSync(p, `${token.trim()}\n`, { mode: 0o600 });
  try {
    chmodSync(p, 0o600);
  } catch {
    /* Windows puede ignorar permisos POSIX */
  }
}

export function clearToken(): void {
  const p = getTokenPath();
  if (existsSync(p)) {
    try {
      unlinkSync(p);
    } catch {
      /* ignore */
    }
  }
}
