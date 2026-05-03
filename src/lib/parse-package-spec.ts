import semver from "semver";

export type ResolvedSpec =
  | { mode: "latest" }
  | { mode: "range"; range: string }
  | { mode: "tag"; tag: string };

const SCOPED_PKG = /^(@[^@]+\/[^@]+)$/;

/** Parsea `@scope/pkg` o `@scope/pkg@spec` (spec = semver, rango o tag dist). */
export function parsePackageSpec(input: string): { name: string; spec: ResolvedSpec } {
  const s = input.trim();
  const dual = s.match(/^(@[^@]+\/[^@]+)@(.+)$/);
  if (dual) {
    const name = dual[1]!;
    const verPart = dual[2]!;
    return { name, spec: resolveVerPart(verPart) };
  }
  if (!SCOPED_PKG.test(s)) {
    throw new Error(`Nombre de artefacto inválido (se espera @scope/name): ${input}`);
  }
  return { name: s, spec: { mode: "latest" } };
}

function resolveVerPart(verPart: string): ResolvedSpec {
  if (semver.valid(verPart)) {
    return { mode: "range", range: verPart };
  }
  if (semver.validRange(verPart)) {
    return { mode: "range", range: verPart };
  }
  return { mode: "tag", tag: verPart };
}
