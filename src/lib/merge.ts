import { existsSync, readFileSync, writeFileSync } from "fs";
import { dirname, mkdirSync } from "path";

const begin = (id: string) => `<!-- awf:begin ${id} -->`;
const end = (id: string) => `<!-- awf:end ${id} -->`;

/** Merge tipo AGENTS.md con bloques delimitados (plan CLI §8.3). */
export function mergeMarkdownBlocks(targetPath: string, incoming: string, markerId: string): void {
  const b = begin(markerId);
  const e = end(markerId);
  mkdirSync(dirname(targetPath), { recursive: true });

  if (!existsSync(targetPath)) {
    writeFileSync(targetPath, `${incoming}\n`, "utf8");
    return;
  }

  const existing = readFileSync(targetPath, "utf8");
  const block = `${b}\n${incoming.trim()}\n${e}\n`;
  const startIdx = existing.indexOf(b);
  const endIdx = existing.indexOf(e);
  if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
    const next =
      existing.slice(0, startIdx) + block + existing.slice(endIdx + e.length).replace(/^\n/, "");
    writeFileSync(targetPath, next, "utf8");
    return;
  }

  writeFileSync(targetPath, `${existing.trimEnd()}\n\n${block}`, "utf8");
}

/** Merge superficial de JSON (primer nivel de claves). */
export function shallowMergeJson(targetPath: string, patch: Record<string, unknown>): void {
  mkdirSync(dirname(targetPath), { recursive: true });
  let base: Record<string, unknown> = {};
  if (existsSync(targetPath)) {
    try {
      base = JSON.parse(readFileSync(targetPath, "utf8")) as Record<string, unknown>;
    } catch {
      throw new Error(`JSON inválido existente: ${targetPath}`);
    }
  }
  const merged = { ...base, ...patch };
  writeFileSync(targetPath, `${JSON.stringify(merged, null, 2)}\n`, "utf8");
}
