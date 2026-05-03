import { mkdirSync } from "fs";
import { join } from "path";
import * as tar from "tar";

const MAX_UNPACK_BYTES = 50 * 1024 * 1024;

function isUnsafeTarPath(entryPath: string): boolean {
  const p = entryPath.replace(/\\/g, "/").replace(/^\.\/+/, "");
  if (!p || p.includes("\0")) return true;
  const segments = p.split("/");
  if (segments.some((s) => s === "..")) return true;
  if (p.startsWith("/") || /^[a-zA-Z]:\//.test(p)) return true;
  return false;
}

/**
 * Extrae el .tgz del registry con límites anti path traversal / tar bomb (tamaño acumulado).
 */
export async function extractTarball(tgzPath: string, destDir: string): Promise<void> {
  mkdirSync(destDir, { recursive: true });
  let unpacked = 0;
  await tar.x({
    file: tgzPath,
    cwd: destDir,
    strict: true,
    preservePaths: false,
    filter: (path, entry) => {
      const t = String(entry.type);
      if (t === "SymbolicLink" || t === "Link") {
        throw new Error("Enlaces simbólicos no permitidos en el tarball del artefacto");
      }
      if (isUnsafeTarPath(path)) {
        throw new Error(`Entrada inválida en tarball: ${path}`);
      }
      unpacked += entry.size ?? 0;
      if (unpacked > MAX_UNPACK_BYTES) {
        throw new Error(
          `Extracción abortada: tamaño descomprimido supera ${MAX_UNPACK_BYTES} bytes (posible tar bomb)`,
        );
      }
      return true;
    },
  });
}

export function packageRoot(extractDir: string): string {
  return join(extractDir, "package");
}
