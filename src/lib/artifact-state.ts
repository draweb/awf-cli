import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { dirname, join } from "path";

export type ArtifactSourceState = {
  lockfileVersion: 1;
  registryUrl: string;
  artifactName: string;
  lastPublishedVersion?: string;
  lastPublishedChecksum?: string;
};

function sanitizeArtifactDir(name: string): string {
  return name.replace(/[^a-zA-Z0-9._@-]+/g, "_");
}

export function sourceStatePath(assetRoot: string, artifactName: string): string {
  return join(assetRoot, ".awf", "source", sanitizeArtifactDir(artifactName), "state.json");
}

export function readArtifactSourceState(assetRoot: string, artifactName: string): ArtifactSourceState | null {
  const p = sourceStatePath(assetRoot, artifactName);
  if (!existsSync(p)) return null;
  try {
    const raw = JSON.parse(readFileSync(p, "utf8")) as unknown;
    if (
      typeof raw === "object" &&
      raw !== null &&
      (raw as ArtifactSourceState).lockfileVersion === 1 &&
      typeof (raw as ArtifactSourceState).registryUrl === "string" &&
      typeof (raw as ArtifactSourceState).artifactName === "string"
    ) {
      return raw as ArtifactSourceState;
    }
    return null;
  } catch {
    return null;
  }
}

export function writeArtifactSourceState(assetRoot: string, state: ArtifactSourceState): void {
  const p = sourceStatePath(assetRoot, state.artifactName);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, `${JSON.stringify(state, Object.keys(state).sort(), 2)}\n`, "utf8");
}
