export function toCsv(
  rows: Record<string, unknown>[],
  columns?: string[],
): string {
  if (rows.length === 0) return "";
  const keys = columns && columns.length > 0 ? columns : Object.keys(rows[0]);
  const escape = (value: unknown) => {
    if (value === null || value === undefined) return "";
    const str = String(value);
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const header = keys.join(",");
  const body = rows.map((row) => keys.map((key) => escape(row[key])).join(","));
  return [header, ...body].join("\n");
}

/** Triggers a browser download of the given rows as a CSV file. */
export function downloadCsv(
  filename: string,
  rows: Record<string, unknown>[],
  columns?: string[],
): void {
  if (typeof window === "undefined") return;
  const csv = toCsv(rows, columns);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
