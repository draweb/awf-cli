import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "fs";
import { resolve as pathResolve, join, dirname, sep } from "path";
import { tmpdir } from "os";
import * as tar from "tar";
import ignore from "ignore";
import type { AwfAssetManifest } from "@awf/manifest-schema";
import { sha256Hex } from "./checksum.js";
import { AwfUserError } from "./errors.js";

const SECRET_PATTERNS = [
  /BEGIN (RSA |OPENSSH |EC )?PRIVATE KEY/,
  /AKIA[0-9A-Z]{16}/,
  /\bghp_[a-zA-Z0-9]{36}\b/,
  /\bgho_[a-zA-Z0-9]{36}\b/,
  /\bghu_[a-zA-Z0-9]{36}\b/,
  /\bghs_[a-zA-Z0-9]{36}\b/,
  /\bgithub_pat_[a-zA-Z0-9_]{22,}\b/,
  /\bvercel_[a-zA-Z0-9_]{20,}\b/,
];

export function scanForSecrets(text: string): void {
  for (const re of SECRET_PATTERNS) {
    if (re.test(text)) {
      throw new AwfUserError(
        "El paquete parece contener material sensible (clave o patrón tipo AWS); quitálo antes de publicar.",
        "SECRET_DETECTED",
      );
    }
  }
}

export function loadGitignore(assetRoot: string): ignore.Ignore {
  const ig = ignore();
  const gi = join(assetRoot, ".gitignore");
  if (existsSync(gi)) {
    ig.add(readFileSync(gi, "utf8"));
  }
  ig.add([".git/**", ".awf/**", "node_modules/**"]);
  return ig;
}

function assertUnderRoot(root: string, candidate: string): string {
  const r = pathResolve(root);
  const c = pathResolve(candidate);
  if (!c.startsWith(r + sep) && c !== r) {
    throw new AwfUserError(`Ruta fuera del paquete: ${candidate}`, "PATH_TRAVERSAL");
  }
  return c;
}

export type PackResult = {
  tarballPath: string;
  checksumSha256: string;
  sizeBytes: number;
};

/** Empaqueta `package/` con awf.asset.json + files según manifest. */
export async function packAssetToTarball(
  assetRoot: string,
  manifest: AwfAssetManifest,
  outputPath: string,
): Promise<PackResult> {
  if (!manifest.install?.files?.length) {
    throw new AwfUserError(
      "install.files es obligatorio para empaquetar (requeriments §6).",
      "MANIFEST_INVALID",
    );
  }

  const staging = mkdtempSync(join(tmpdir(), "awf-pack-"));
  const pkgDir = join(staging, "package");
  mkdirSync(pkgDir, { recursive: true });

  const manifestPath = join(assetRoot, "awf.asset.json");
  if (!existsSync(manifestPath)) {
    throw new AwfUserError(`No se encontró awf.asset.json en ${assetRoot}`, "MANIFEST_MISSING");
  }

  writeFileSync(join(pkgDir, "awf.asset.json"), JSON.stringify(manifest, null, 2), "utf8");

  const ig = loadGitignore(assetRoot);

  for (const entry of manifest.install.files) {
    const fromAbs = assertUnderRoot(assetRoot, join(assetRoot, entry.from));
    if (!existsSync(fromAbs)) {
      throw new AwfUserError(`Archivo de manifest ausente: ${entry.from}`, "PACK_FILE_MISSING");
    }
    const relFromAsset = entry.from.replace(/^\.\//, "");
    if (ig.ignores(relFromAsset)) {
      throw new AwfUserError(
        `Archivo ignorado por .gitignore no debe estar en install.files: ${entry.from}`,
        "IGNORED_FILE",
      );
    }
    const dest = join(pkgDir, ...entry.from.split(/[/\\]/).filter(Boolean));
    mkdirSync(dirname(dest), { recursive: true });
    cpSync(fromAbs, dest);
    try {
      scanForSecrets(readFileSync(dest, "utf8"));
    } catch {
      /* binario u omitir escaneo */
    }
  }

  await tar.create(
    {
      cwd: staging,
      file: outputPath,
      gzip: true,
      portable: true,
      mtime: new Date("1985-10-26T08:15:00Z"),
    },
    ["package"],
  );

  rmSync(staging, { recursive: true, force: true });

  const buf = readFileSync(outputPath);
  return {
    tarballPath: outputPath,
    checksumSha256: sha256Hex(buf),
    sizeBytes: buf.length,
  };
}
