import { z } from "zod";

/** A value a CSV cell can hold, as the export reads it from the database. */
export const csvValueSchema = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.date(),
  z.null(),
  z.json(),
]);

export type CsvValue = z.infer<typeof csvValueSchema>;

export type CsvRow = Record<string, CsvValue>;

const primitiveSchema = z.union([z.string(), z.number(), z.boolean()]);

/** Cells a spreadsheet would run as a formula unless defused (CSV injection). */
const FORMULA_START = /^[=+\-@\t\r]/u;

function formatCell(value: CsvValue | undefined): string {
  if (value === null || value === undefined) {
    return "";
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  const primitive = primitiveSchema.safeParse(value);

  if (!primitive.success) {
    return JSON.stringify(value);
  }

  const text = String(primitive.data);

  return FORMULA_START.test(text) ? `'${text}` : text;
}

function quote(cell: string) {
  return /[",\n\r]/u.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell;
}

/**
 * RFC 4180 CSV with a header row from `columns`. Instants are ISO-8601 UTC,
 * structured values JSON, and text that a spreadsheet would treat as a
 * formula is prefixed with an apostrophe.
 */
export function toCsv(columns: readonly string[], rows: readonly CsvRow[]) {
  const lines = [
    columns.map((column) => quote(column)).join(","),
    ...rows.map((row) =>
      columns.map((column) => quote(formatCell(row[column]))).join(",")
    ),
  ];

  return `${lines.join("\r\n")}\r\n`;
}
