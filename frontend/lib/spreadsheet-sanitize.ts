/**
 * Neutralize spreadsheet formula injection (CSV/Excel DDE) for user-controlled
 * text cells that begin with `=`, `+`, `-`, `@`, tab, or carriage return.
 */
export function sanitizeSpreadsheetCell(value: string | null | undefined): string {
  if (value == null) return "";
  const str = String(value);
  if (!str) return "";
  // Preserve ordinary negative numbers (e.g. "-5", "-12.5") while neutralizing formulas.
  if (/^-[0-9]+(\.[0-9]+)?$/.test(str.trim())) return str;
  if (/^[\t\r\n]*[=+\-@]/.test(str)) {
    return `'${str}`;
  }
  return str;
}
