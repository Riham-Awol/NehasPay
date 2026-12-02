import { EXPORT_COLUMNS } from "./columns";

/**
 * RFC 4180 CSV with spreadsheet formula-injection protection: cells starting
 * with = + - @ tab or CR are prefixed with an apostrophe so Excel/Sheets treat
 * them as text.
 */
export function csvCell(value) {
  let s = value == null ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\r\n]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function transactionsToCsv(rows) {
  const lines = [EXPORT_COLUMNS.map((c) => csvCell(c.label)).join(",")];
  for (const row of rows) lines.push(EXPORT_COLUMNS.map((c) => csvCell(c.value(row))).join(","));
  // BOM so Excel opens UTF-8 correctly.
  return `﻿${lines.join("\r\n")}\r\n`;
}
