/** Tabla ASCII con columnas alineadas (padding por espacios). */

function padCell(s: string, width: number): string {
  const t = s.length > width ? s.slice(0, width) : s;
  return t + " ".repeat(width - t.length);
}

export function formatTable(headers: string[], rows: string[][]): string {
  if (!headers.length) return "";
  const colCount = headers.length;
  const widths = headers.map((h, i) => {
    let w = h.length;
    for (const row of rows) {
      const cell = row[i] ?? "";
      if (cell.length > w) w = cell.length;
    }
    return w;
  });

  const sep = widths.map((w) => "-".repeat(w)).join("-+-");
  const headerLine = headers.map((h, i) => padCell(h, widths[i]!)).join(" | ");
  const body = rows.map((row) =>
    widths.map((w, i) => padCell(row[i] ?? "", w)).join(" | "),
  );

  return [headerLine, sep, ...body].join("\n");
}
