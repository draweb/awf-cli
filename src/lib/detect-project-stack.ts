import { existsSync } from "fs";
import { resolve } from "path";

/** Heurística de stacks desde archivos en la raíz del proyecto. */
export function detectProjectStacks(cwd: string): string[] {
  const stack: string[] = [];
  const files = [
    ["package.json", "javascript"],
    ["next.config.js", "nextjs"],
    ["next.config.mjs", "nextjs"],
    ["next.config.ts", "nextjs"],
    ["vite.config.ts", "vite"],
    ["nest-cli.json", "nestjs"],
    ["tsconfig.json", "typescript"],
    ["docker-compose.yml", "docker"],
  ] as const;
  for (const [f, tag] of files) {
    if (existsSync(resolve(cwd, f))) stack.push(tag);
  }
  return [...new Set(stack)];
}
