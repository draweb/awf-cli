import { describe, expect, it } from "vitest";
import { parseApiErrorBody } from "./errors.js";

describe("parseApiErrorBody", () => {
  it("parsea error JSON del servidor", () => {
    const e = parseApiErrorBody(
      JSON.stringify({ error: { code: "VERSION_EXISTS", message: "dup" } }),
      409,
    );
    expect(e.code).toBe("VERSION_EXISTS");
    expect(e.message).toContain("dup");
  });

  it("HTTP 500 sin JSON sugiere limpiar .next en dev", () => {
    const e = parseApiErrorBody("Internal Server Error", 500);
    expect(e.code).toBe("HTTP_ERROR");
    expect(e.message).toContain("apps/web/.next");
  });
});
