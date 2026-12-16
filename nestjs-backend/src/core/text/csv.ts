/** CSV with every cell quoted and formulas defused (same rules as the web). */
export type CsvCell = string | number | boolean | null | undefined;

export function toCsv(rows: CsvCell[][]): string {
  return rows
    .map((row) =>
      row
        .map((cell) => {
          const text = cell === null || cell === undefined ? "" : String(cell);
          const risky = typeof cell !== "number" && /^[=+\-@\t\r]/.test(text);
          return `"${(risky ? `'${text}` : text).replace(/"/g, '""')}"`;
        })
        .join(","),
    )
    .join("\r\n");
}
