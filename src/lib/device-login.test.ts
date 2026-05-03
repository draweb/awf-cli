import { describe, expect, it, vi, afterEach } from "vitest";
import { pollDeviceTokenOnce } from "./device-login.js";
import type { CliRuntime } from "../runtime.js";

const rt: CliRuntime = { json: false, requestId: "test-req" };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("pollDeviceTokenOnce", () => {
  it("detecta authorization_pending", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({ authorization_pending: true, error: "authorization_pending" }, { status: 200 }),
      ),
    );
    const r = await pollDeviceTokenOnce(rt, "http://localhost:3000", "devcode");
    expect(r.kind).toBe("pending");
  });

  it("detecta success con access_token", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json(
          { access_token: "awf_cli_testtoken", token_type: "Bearer", expires_in: 3600 },
          { status: 200 },
        ),
      ),
    );
    const r = await pollDeviceTokenOnce(rt, "http://localhost:3000", "devcode");
    expect(r.kind).toBe("success");
    if (r.kind === "success") {
      expect(r.access_token).toMatch(/^awf_cli_/);
    }
  });
});
