/** CSV export shared by every screen. */

export type CsvCell = string | number | boolean | null | undefined;

/** Quotes every cell; a leading formula character is defused for spreadsheets. */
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

export function downloadCsv(fileName: string, csv: string) {
  // The BOM makes Excel read Telugu and Hindi names as UTF-8.
  const url = URL.createObjectURL(
    new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}
