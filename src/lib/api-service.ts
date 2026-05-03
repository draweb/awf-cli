import type { CliRuntime } from "../runtime.js";
import type {
  ResolveOk,
  MeOk,
  InstallEventRequestBody,
  WorkspaceListOk,
  WorkspacesListQuery,
  CreateArtifactRequestBody,
  CreateArtifactOk,
  ArtifactDetailOk,
  ArtifactVersionGetOk,
  WorkspaceGetOk,
  CreateWorkspaceRequestBody,
  CreateWorkspaceOk,
  UpdateWorkspaceRequestBody,
  PutWorkspaceArtifactsBody,
  AwfWorkspaceJson,
  WorkspaceMatchRequestBody,
  WorkspaceMatchOk,
} from "@awf/api-contract";
import {
  authMeUrl,
  healthUrl,
  installEventsUrl,
  normalizeRegistryUrl,
  resolveUrl,
  searchUrl,
  tarballUrl,
  validateManifestUrl,
  versionsPostUrl,
  workspacesListUrl,
  artifactsCollectionUrl,
  artifactDetailUrl,
  artifactVersionDetailUrl,
  workspaceDetailUrl,
  workspacePatchUrl,
  workspaceArtifactsPutUrl,
  workspaceSnapshotUrl,
  workspacesMatchUrl,
} from "@awf/api-contract";
import { awfFetch, expectJson, publishTimeout } from "./http-client.js";
import type { ResolvedSpec } from "./parse-package-spec.js";
import { sha256Hex } from "./checksum.js";
import { AwfUserError, parseApiErrorBody } from "./errors.js";

function applyResolveQuery(u: URL, spec: ResolvedSpec): void {
  if (spec.mode === "latest") return;
  if (spec.mode === "tag") {
    u.searchParams.set("tag", spec.tag);
    return;
  }
  u.searchParams.set("range", spec.range);
}

export async function apiResolve(
  rt: CliRuntime,
  registryBase: string,
  artifactName: string,
  spec: ResolvedSpec,
): Promise<ResolveOk> {
  const u = resolveUrl(normalizeRegistryUrl(registryBase), artifactName);
  applyResolveQuery(u, spec);
  const res = await awfFetch(rt, u);
  return expectJson<ResolveOk>(res);
}

export async function apiDownloadTarball(
  rt: CliRuntime,
  registryBase: string,
  artifactName: string,
  version: string,
  expectedChecksum: string,
): Promise<Buffer> {
  const u = tarballUrl(normalizeRegistryUrl(registryBase), artifactName, version);
  const res = await awfFetch(rt, u, {}, 120_000);
  if (!res.ok) {
    const text = await res.text();
    throw parseApiErrorBody(text, res.status);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  const hdr = res.headers.get("x-checksum-sha256");
  const digest = sha256Hex(buf);
  if (digest !== expectedChecksum) {
    throw new AwfUserError(
      "CHECKSUM_MISMATCH: el tarball descargado no coincide con checksumSha256 del registry.",
      "CHECKSUM_MISMATCH",
    );
  }
  if (hdr && hdr !== digest) {
    throw new AwfUserError(
      "Checksum del header HTTP distinto del cuerpo descargado.",
      "CHECKSUM_MISMATCH",
    );
  }
  return buf;
}

export async function apiMe(rt: CliRuntime, registryBase: string): Promise<MeOk> {
  const u = authMeUrl(normalizeRegistryUrl(registryBase));
  const res = await awfFetch(rt, u);
  return expectJson<MeOk>(res);
}

export async function apiPostInstallEvent(
  rt: CliRuntime,
  registryBase: string,
  body: InstallEventRequestBody,
): Promise<void> {
  const u = installEventsUrl(normalizeRegistryUrl(registryBase));
  const res = await awfFetch(rt, u, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  await expectJson(res);
}

export async function apiSearch(
  rt: CliRuntime,
  registryBase: string,
  q: string,
  type?: string,
): Promise<{ items: unknown[] }> {
  const u = searchUrl(normalizeRegistryUrl(registryBase));
  u.searchParams.set("q", q);
  if (type) u.searchParams.set("type", type);
  const res = await awfFetch(rt, u);
  return expectJson(res);
}

/** GET /api/v1/workspaces — una página (usar cursor para paginar). */
export async function apiListWorkspaces(
  rt: CliRuntime,
  registryBase: string,
  query: WorkspacesListQuery,
): Promise<WorkspaceListOk> {
  const u = workspacesListUrl(normalizeRegistryUrl(registryBase), query);
  const res = await awfFetch(rt, u);
  return expectJson<WorkspaceListOk>(res);
}

export async function apiValidateManifestRemote(
  rt: CliRuntime,
  registryBase: string,
  manifest: unknown,
): Promise<{ valid: boolean; manifest?: unknown; errors?: unknown }> {
  const u = validateManifestUrl(normalizeRegistryUrl(registryBase));
  const res = await awfFetch(rt, u, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ manifest }),
  });
  return expectJson(res);
}

export async function apiPublishVersion(
  rt: CliRuntime,
  registryBase: string,
  artifactName: string,
  form: FormData,
): Promise<{ version: unknown }> {
  const u = versionsPostUrl(normalizeRegistryUrl(registryBase), artifactName);
  const res = await awfFetch(
    rt,
    u,
    {
      method: "POST",
      body: form,
      headers: {},
    },
    publishTimeout(),
  );
  return expectJson(res);
}

/** Health público (sin PAT). */
export async function apiHealth(registryBase: string): Promise<{ status?: string; db?: string }> {
  const u = healthUrl(normalizeRegistryUrl(registryBase));
  const res = await fetch(u, { redirect: "follow", signal: AbortSignal.timeout(10_000) });
  const text = await res.text();
  try {
    return JSON.parse(text) as { status?: string; db?: string };
  } catch {
    return { status: "unknown" };
  }
}

export async function apiCreateArtifact(
  rt: CliRuntime,
  registryBase: string,
  body: CreateArtifactRequestBody,
): Promise<CreateArtifactOk> {
  const u = artifactsCollectionUrl(normalizeRegistryUrl(registryBase));
  const res = await awfFetch(rt, u, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return expectJson<CreateArtifactOk>(res);
}

export async function apiGetArtifact(
  rt: CliRuntime,
  registryBase: string,
  artifactName: string,
): Promise<ArtifactDetailOk> {
  const u = artifactDetailUrl(normalizeRegistryUrl(registryBase), artifactName);
  const res = await awfFetch(rt, u);
  return expectJson<ArtifactDetailOk>(res);
}

export async function apiGetArtifactVersion(
  rt: CliRuntime,
  registryBase: string,
  artifactName: string,
  version: string,
): Promise<ArtifactVersionGetOk> {
  const u = artifactVersionDetailUrl(normalizeRegistryUrl(registryBase), artifactName, version);
  const res = await awfFetch(rt, u);
  return expectJson<ArtifactVersionGetOk>(res);
}

export async function apiGetWorkspace(
  rt: CliRuntime,
  registryBase: string,
  workspaceId: string,
): Promise<WorkspaceGetOk> {
  const u = workspaceDetailUrl(normalizeRegistryUrl(registryBase), workspaceId);
  const res = await awfFetch(rt, u);
  return expectJson<WorkspaceGetOk>(res);
}

export async function apiCreateWorkspace(
  rt: CliRuntime,
  registryBase: string,
  body: CreateWorkspaceRequestBody,
): Promise<CreateWorkspaceOk> {
  const u = workspacesListUrl(normalizeRegistryUrl(registryBase));
  const res = await awfFetch(rt, u, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return expectJson<CreateWorkspaceOk>(res);
}

export async function apiPatchWorkspace(
  rt: CliRuntime,
  registryBase: string,
  workspaceId: string,
  body: UpdateWorkspaceRequestBody,
): Promise<WorkspaceGetOk> {
  const u = workspacePatchUrl(normalizeRegistryUrl(registryBase), workspaceId);
  const res = await awfFetch(rt, u, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return expectJson<WorkspaceGetOk>(res);
}

export async function apiPutWorkspaceArtifacts(
  rt: CliRuntime,
  registryBase: string,
  workspaceId: string,
  body: PutWorkspaceArtifactsBody,
): Promise<unknown> {
  const u = workspaceArtifactsPutUrl(normalizeRegistryUrl(registryBase), workspaceId);
  const res = await awfFetch(rt, u, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return expectJson(res);
}

export async function apiFetchWorkspaceSnapshot(
  rt: CliRuntime,
  registryBase: string,
  workspaceId: string,
): Promise<AwfWorkspaceJson> {
  const u = workspaceSnapshotUrl(normalizeRegistryUrl(registryBase), workspaceId);
  const res = await awfFetch(rt, u);
  if (!res.ok) {
    const text = await res.text();
    throw parseApiErrorBody(text, res.status);
  }
  const text = await res.text();
  try {
    return JSON.parse(text) as AwfWorkspaceJson;
  } catch {
    throw new AwfUserError("Respuesta del snapshot no es JSON válido.", "INVALID_RESPONSE", 500);
  }
}

export async function apiMatchWorkspaces(
  rt: CliRuntime,
  registryBase: string,
  body: WorkspaceMatchRequestBody & { limit?: number },
): Promise<WorkspaceMatchOk> {
  const u = workspacesMatchUrl(normalizeRegistryUrl(registryBase));
  const res = await awfFetch(rt, u, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return expectJson<WorkspaceMatchOk>(res);
}
