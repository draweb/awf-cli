import { describe, expect, it } from "vitest";
import { manifestsJsonEquivalent, sortKeysDeep } from "./json-canonical.js";

describe("sortKeysDeep", () => {
  it("ordena claves en objetos anidados", () => {
    expect(sortKeysDeep({ b: 1, a: { z: 2, y: 3 } })).toEqual({ a: { y: 3, z: 2 }, b: 1 });
  });
});

describe("manifestsJsonEquivalent", () => {
  it("considera iguales objetos con distinto orden de claves", () => {
    expect(
      manifestsJsonEquivalent(
        { name: "@x/a", version: "1.0.0", type: "skill", install: { files: [] } },
        { install: { files: [] }, version: "1.0.0", type: "skill", name: "@x/a" },
      ),
    ).toBe(true);
  });

  it("detecta diferencias semánticas", () => {
    expect(manifestsJsonEquivalent({ version: "1.0.0" }, { version: "1.0.1" })).toBe(false);
  });
});
