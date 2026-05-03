import type { CliRuntime } from "../runtime.js";
import type { DeviceCodeOk } from "@awf/api-contract";
import { authDeviceCodeUrl, authDeviceTokenUrl, normalizeRegistryUrl } from "@awf/api-contract";
import { awfFetch, expectJson } from "./http-client.js";
import { parseApiErrorBody } from "./errors.js";

export type PollDeviceTokenResult =
  | { kind: "pending" }
  | { kind: "slow_down" }
  | { kind: "success"; access_token: string; expires_in: number }
  | { kind: "error"; status: number; body: string };

export async function requestDeviceCode(rt: CliRuntime, registryBase: string): Promise<DeviceCodeOk> {
  const u = authDeviceCodeUrl(normalizeRegistryUrl(registryBase));
  const res = await awfFetch(rt, u, { method: "POST" });
  return expectJson<DeviceCodeOk>(res);
}

export async function pollDeviceTokenOnce(
  rt: CliRuntime,
  registryBase: string,
  device_code: string,
): Promise<PollDeviceTokenResult> {
  const u = authDeviceTokenUrl(normalizeRegistryUrl(registryBase));
  const res = await awfFetch(rt, u, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ device_code }),
  });
  const text = await res.text();
  if (!res.ok) {
    return { kind: "error", status: res.status, body: text };
  }
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return { kind: "error", status: res.status, body: text };
  }
  if (data.authorization_pending === true) return { kind: "pending" };
  if (data.slow_down === true) return { kind: "slow_down" };
  if (typeof data.access_token === "string") {
    return {
      kind: "success",
      access_token: data.access_token,
      expires_in: typeof data.expires_in === "number" ? data.expires_in : Number(data.expires_in) || 0,
    };
  }
  return { kind: "error", status: res.status, body: text };
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export type DeviceLoginFlowOptions = {
  noBrowser: boolean;
  json: boolean;
};

export async function runDeviceLoginFlow(
  rt: CliRuntime,
  registryBase: string,
  opts: DeviceLoginFlowOptions,
  log: { info: (msg: string) => void; warn: (msg: string) => void },
): Promise<{ access_token: string; registry: string }> {
  if (process.env.AWF_TOKEN?.trim()) {
    throw new Error(
      "AWF_TOKEN está definido: usá `awf login --pat` para guardar un PAT, o quitá AWF_TOKEN para el login por navegador.",
    );
  }

  const start = await requestDeviceCode(rt, registryBase);
  const { verification_uri, device_code, expires_in, interval } = start;
  const deadline = Date.now() + expires_in * 1000;
  const pollMs = Math.max(2000, (interval ?? 5) * 1000);

  if (!opts.noBrowser) {
    const open = (await import("open")).default;
    await open(verification_uri);
  } else {
    log.info(`Abrí esta URL en el navegador (iniciá sesión y autorizá el CLI):\n${verification_uri}`);
  }

  if (!opts.json) {
    log.info("Esperando autorización en el navegador…");
  }

  while (Date.now() < deadline) {
    await sleep(pollMs);
    const result = await pollDeviceTokenOnce(rt, registryBase, device_code);
    if (result.kind === "pending") continue;
    if (result.kind === "slow_down") {
      await sleep(pollMs);
      continue;
    }
    if (result.kind === "success") {
      return { access_token: result.access_token, registry: normalizeRegistryUrl(registryBase) };
    }
    throw parseApiErrorBody(result.body, result.status);
  }

  throw new Error("Tiempo de espera agotado: no se autorizó el dispositivo. Ejecutá awf login de nuevo.");
}
