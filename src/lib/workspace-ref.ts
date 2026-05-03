import type { CliRuntime } from "../runtime.js";
import { AwfUserError } from "./errors.js";
import { apiGetWorkspace, apiListWorkspaces } from "./api-service.js";

const LOOKS_LIKE_ID = /^[a-z0-9]{20,}$/i;

/**
 * Resuelve una referencia de usuario (UUID/cuid o slug exacto) al workspace en el registry.
 */
export async function resolveWorkspaceRef(
  rt: CliRuntime,
  registryBase: string,
  ref: string,
): Promise<{ id: string; slug: string }> {
  const trimmed = ref.trim();
  if (!trimmed) {
    throw new AwfUserError("Referencia de workspace vacía.", "VALIDATION_ERROR", 400);
  }

  if (LOOKS_LIKE_ID.test(trimmed)) {
    try {
      const d = await apiGetWorkspace(rt, registryBase, trimmed);
      return { id: d.workspace.id, slug: d.workspace.slug };
    } catch (e) {
      if (e instanceof AwfUserError && (e.httpStatus === 404 || e.code === "NOT_FOUND")) {
        /* continuar a búsqueda por slug */
      } else {
        throw e;
      }
    }
  }

  let cursor: string | null | undefined;
  for (let page = 0; page < 50; page += 1) {
    const pageRes = await apiListWorkspaces(rt, registryBase, {
      limit: 100,
      cursor: cursor ?? undefined,
      q: trimmed,
    });
    const exact = pageRes.items.find((i) => i.slug === trimmed);
    if (exact) {
      return { id: exact.id, slug: exact.slug };
    }
    if (!pageRes.nextCursor) break;
    cursor = pageRes.nextCursor;
  }

  throw new AwfUserError(`Workspace no encontrado: ${trimmed}`, "NOT_FOUND", 404);
}
