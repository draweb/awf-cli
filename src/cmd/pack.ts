import type { Command } from "commander";
import { readFileSync } from "fs";
import { join, resolve } from "path";
import { parseAwfAssetManifest } from "@awf/manifest-schema";
import { packAssetToTarball } from "../lib/pack-asset.js";
import { runtimeFrom } from "./util.js";
import { createLogger } from "../lib/logger.js";

type PackOpts = {
  cwd?: string;
  output?: string;
};

export function registerPack(program: Command): void {
  program
    .command("pack")
    .description("Empaqueta awf.asset.json + files en un .tgz local")
    .option("--cwd <dir>", "Directorio del asset", ".")
    .option("-o, --output <file>", "Archivo de salida")
    .action(async (opts: PackOpts, cmd: Command) => {
      const rt = runtimeFrom(cmd);
      const log = createLogger(rt);
      const assetRoot = resolve(process.cwd(), opts.cwd ?? ".");
      const raw = JSON.parse(readFileSync(join(assetRoot, "awf.asset.json"), "utf8")) as unknown;
      const manifest = parseAwfAssetManifest(raw);
      const defaultName = `${manifest.name.replace(/^@[^/]+\//, "").replace(/\//g, "-")}-${manifest.version}.tgz`;
      const out = resolve(process.cwd(), opts.output ?? defaultName);
      const result = await packAssetToTarball(assetRoot, manifest, out);
      log.info(`Tarball: ${result.tarballPath}`);
      log.info(`SHA-256: ${result.checksumSha256}`);
      log.jsonPayload(true, {
        path: result.tarballPath,
        checksumSha256: result.checksumSha256,
        sizeBytes: result.sizeBytes,
      });
    });
}
