declare const __AWF_VERSION__: string | undefined;

/** Versión del paquete npm `awf` (inyectada en build). En tests/dev usa fallback. */
export function readCliVersion(): string {
  return typeof __AWF_VERSION__ === "string" ? __AWF_VERSION__ : "0.0.0-dev";
}
