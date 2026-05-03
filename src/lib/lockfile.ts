import { readFileSync, writeFileSync, existsSync, renameSync, mkdirSync } from "fs";
import { dirname, join } from "path";
import { z } from "zod";
import { tmpdir } from "os";
import { randomBytes } from "crypto";

/** URL del tarball o `local://…` solo en desarrollo con almacenamiento local del servidor. */
const resolvedUrl = z
  .string()
  .min(1)
  .refine(
    (s) => z.string().url().safeParse(s).success || s.startsWith("local://"),
    "resolved debe ser URL https o local:// (solo dev)",
  );

const lockSchema = z.object({
  lockfileVersion: z.literal(1),
  artifacts: z.record(
    z.string(),
    z.object({
      version: z.string(),
      resolved: resolvedUrl,
      checksumSha256: z.string(),
    }),
  ),
});

export type LockFile = z.infer<typeof lockSchema>;

export function readLockfile(root: string): LockFile | null {
  const path = join(root, "awf.lock.json");
  if (!existsSync(path)) return null;
  const raw = readFileSync(path, "utf8");
  const parsed = lockSchema.safeParse(JSON.parse(raw) as unknown);
  if (!parsed.success) return null;
  return parsed.data;
}

export function writeLockfileAtomic(root: string, data: LockFile): void {
  const sorted: LockFile = {
    lockfileVersion: 1,
    artifacts: sortRecord(data.artifacts),
  };
  const path = join(root, "awf.lock.json");
  const dir = dirname(path);
  mkdirSync(dir, { recursive: true });
  const tmp = join(tmpdir(), `awf-lock-${randomBytes(8).toString("hex")}.json`);
  writeFileSync(tmp, `${JSON.stringify(sorted, null, 2)}\n`, "utf8");
  renameSync(tmp, path);
}

function sortRecord<K extends string, V>(r: Record<K, V>): Record<K, V> {
  const keys = Object.keys(r).sort() as K[];
  const out = {} as Record<K, V>;
  for (const k of keys) {
    out[k] = r[k];
  }
  return out;
}

export function emptyLockfile(): LockFile {
  return { lockfileVersion: 1, artifacts: {} };
}
