import { readCliVersion } from "./version.js";
import type { CliRuntime } from "../runtime.js";
import { parseApiErrorBody } from "./errors.js";
import { readToken } from "./auth-store.js";

export type HttpOptions = {
  method?: string;
  headers?: Record<string, string>;
  body?: BodyInit | null;
};

const DEFAULT_TIMEOUT_MS = 60_000;
const PUBLISH_TIMEOUT_MS = 300_000;

export async function awfFetch(
  rt: CliRuntime,
  url: string | URL,
  options: HttpOptions = {},
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<Response> {
  const token = readToken();
  const headers: Record<string, string> = {
    "User-Agent": `awf/${readCliVersion()}`,
    "X-Request-Id": rt.requestId,
    Accept: "application/json, */*",
    ...options.headers,
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  if (options.body instanceof FormData) {
    delete headers["Content-Type"];
  }

  return fetch(url, {
    method: options.method ?? "GET",
    headers,
    body: options.body ?? undefined,
    redirect: "follow",
    signal: AbortSignal.timeout(timeoutMs),
  });
}

export async function expectJson<T>(res: Response): Promise<T> {
  const text = await res.text();
  if (!res.ok) {
    throw parseApiErrorBody(text, res.status);
  }
  return JSON.parse(text) as T;
}

export function publishTimeout(): number {
  return PUBLISH_TIMEOUT_MS;
}
