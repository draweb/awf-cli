import { readFileSync } from "fs";
import { defineConfig } from "tsup";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as {
  version: string;
};

export default defineConfig({
  entry: { cli: "src/main.ts" },
  format: ["cjs"],
  platform: "node",
  target: "node20",
  outDir: "dist",
  clean: true,
  sourcemap: true,
  /** Incluir paquetes workspace en el bundle — consumo CJS sin depender de exports ESM sueltos */
  noExternal: [/^@awf\//],
  banner: {
    js: "#!/usr/bin/env node",
  },
  define: {
    __AWF_VERSION__: JSON.stringify(pkg.version),
  },
});
