import semver from "semver";
import type { ArtifactVersionRecord } from "@awf/api-contract";

/** Mayor SemVer entre versiones publicadas (solo strings válidas). */
export function maxPublishedSemver(versions: ArtifactVersionRecord[]): string | null {
  const published = versions.filter((v) => v.status === "published").map((v) => v.version);
  const valid = published.filter((v): v is string => semver.valid(v) !== null);
  if (!valid.length) return null;
  const sorted = semver.rsort(valid);
  return sorted[0] ?? null;
}

export function assertNewVersionAllowed(newVersion: string, latestPublished: string | null): void {
  if (!semver.valid(newVersion)) {
    throw new Error(`Versión SemVer inválida en awf.asset.json: ${newVersion}`);
  }
  if (!latestPublished) return;
  if (!semver.valid(latestPublished)) return;
  if (semver.lte(newVersion, latestPublished)) {
    throw new Error(
      `La versión ${newVersion} debe ser mayor que la última publicada (${latestPublished}). Incrementá version en awf.asset.json.`,
    );
  }
}
