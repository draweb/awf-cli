import type { ApiErrorBody } from "@awf/api-contract";

export class AwfUserError extends Error {
  constructor(
    message: string,
    public readonly code: string = "CLI_ERROR",
    public readonly httpStatus?: number,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "AwfUserError";
  }
}

export const ERROR_HINTS: Record<string, string> = {
  MANIFEST_INVALID: "Revisá awf.asset.json; el schema y campos requeridos deben ser correctos.",
  VERSION_EXISTS: "Esa versión ya existe; incrementá version en awf.asset.json.",
  UNAUTHORIZED: "Token inválido o vencido; ejecutá awf login o definí AWF_TOKEN.",
  FORBIDDEN: "Tu PAT no tiene permisos suficientes (scopes) para esta acción.",
  NOT_FOUND: "Artefacto o versión no encontrada, o sin acceso.",
  VERSION_NOT_FOUND: "La versión no está publicada (o el nombre no coincide).",
  RATE_LIMITED: "Demasiadas peticiones; reintentá en unos segundos.",
  VALIDATION_ERROR: "Parámetros o cuerpo inválido; revisá el mensaje de detalle.",
  CHECKSUM_MISMATCH: "El tarball descargado no coincide con el checksum esperado.",
  INTERNAL: "Error en el servidor; reintentá o contactá al equipo de plataforma.",
};

export function parseApiErrorBody(text: string, status: number): AwfUserError {
  try {
    const j = JSON.parse(text) as ApiErrorBody;
    if (j?.error?.code && j?.error?.message) {
      const code = j.error.code;
      const hint = ERROR_HINTS[code];
      const msg = hint ? `${j.error.message} — ${hint}` : j.error.message;
      return new AwfUserError(msg, code, status, j.error.details);
    }
  } catch {
    /* fallthrough */
  }

  const t = text.trim();
  const isHtml = t.startsWith("<!") || t.toLowerCase().includes("<html");
  const shortNonJson =
    status >= 500 && !t.startsWith("{") && (t.length < 400 || isHtml || t === "Internal Server Error");

  if (shortNonJson) {
    return new AwfUserError(
      `El registry respondió HTTP ${status} sin JSON de error (suele ser página HTML de Next). Si corrés el panel en dev: borrá apps/web/.next, reiniciá pnpm --filter web dev y volvé a ejecutar awf login.`,
      "HTTP_ERROR",
      status,
    );
  }

  return new AwfUserError(text || `HTTP ${status}`, "HTTP_ERROR", status);
}
