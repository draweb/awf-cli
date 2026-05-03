import { describe, it, expect } from "vitest";
import { buildWorkspaceListQuery } from "./workspace.js";

describe("buildWorkspaceListQuery", () => {
  it("fija status active y no admite otro filtro", () => {
    expect(buildWorkspaceListQuery({ limit: 50 })).toEqual({
      limit: 50,
      status: "active",
    });
    expect(buildWorkspaceListQuery({ limit: 10, q: "foo" })).toEqual({
      limit: 10,
      status: "active",
      q: "foo",
    });
  });
});
