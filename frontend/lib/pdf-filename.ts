/**
 * Build unique, filesystem-safe PDF download names:
 *   scot-it-asset-register-krishan-2026-11-07-1430.pdf
 */

const MAX_PART_LENGTH = 48;

/** Lowercase, hyphenated slug with no special characters. */
export function sanitizePdfFilenamePart(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_PART_LENGTH)
    .replace(/-+$/g, "");
}

/** Local timestamp `YYYY-MM-DD-HHMM` so same-day re-downloads do not collide. */
export function pdfTimestamp(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${year}-${month}-${day}-${hours}${minutes}`;
}

/**
 * Join descriptive parts + date/time into a final `.pdf` filename.
 * Falsy / empty parts are skipped. Already-sanitized stems are re-sanitized safely.
 */
export function buildPdfFilename(
  ...parts: Array<string | null | undefined | false>
): string {
  const cleaned = parts
    .filter((part): part is string => typeof part === "string" && part.trim().length > 0)
    .map(sanitizePdfFilenamePart)
    .filter(Boolean);

  const stem = cleaned.length > 0 ? cleaned.join("-") : "scot-report";
  return `${stem}-${pdfTimestamp()}.pdf`;
}
