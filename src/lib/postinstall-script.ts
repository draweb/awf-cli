import { execFile } from "child_process";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

const POSTINSTALL_TIMEOUT_MS = 120_000;

export async function runPostinstallScript(
  workspaceRoot: string,
  script: string,
): Promise<void> {
  const [cmd, ...args] = parseShellLike(script);
  await execFileAsync(cmd, args, {
    cwd: workspaceRoot,
    timeout: POSTINSTALL_TIMEOUT_MS,
    windowsHide: true,
    env: { ...process.env, npm_config_yes: "true" },
  });
}

/** MVP: comando simple sin pipes; divide por espacios respetando comillas mínimas. */
function parseShellLike(script: string): string[] {
  const s = script.trim();
  const parts: string[] = [];
  let cur = "";
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (quote) {
      if (c === quote) quote = null;
      else cur += c;
      continue;
    }
    if (c === '"' || c === "'") {
      quote = c as '"' | "'";
      continue;
    }
    if (/\s/.test(c)) {
      if (cur.length) {
        parts.push(cur);
        cur = "";
      }
      continue;
    }
    cur += c;
  }
  if (cur.length) parts.push(cur);
  if (parts.length === 0) throw new Error("postinstall vacío");
  return parts;
}
