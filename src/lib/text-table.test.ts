import { describe, expect, it } from "vitest";
import { formatTable } from "./text-table.js";

describe("formatTable", () => {
  it("alinea columnas y separador", () => {
    const out = formatTable(
      ["a", "bee"],
      [
        ["1", "two"],
        ["xx", "y"],
      ],
    );
    expect(out).toBe("a  | bee\n---+----\n1  | two\nxx | y  ");
  });

  it("ensancha la columna si alguna fila supera el header", () => {
    const out = formatTable(["id"], [["abcd"], ["efghijkl"]]);
    expect(out).toBe("id      \n--------\nabcd    \nefghijkl");
  });
});
