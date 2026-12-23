import { AssetCategory } from '@prisma/client';

export const IT_BUILTIN_TYPES = [
  'Laptop',
  'Desktop',
  'Monitor',
  'Mouse',
  'Keyboard',
  'Printer',
  'SSD',
  'Projector',
  'Dock',
  'Access Point',
] as const;

export const NON_IT_BUILTIN_TYPES = [
  'Desk',
  'Chair',
  'Cabinet',
  'Table',
  'Whiteboard',
  'Air Conditioner',
] as const;

const IT_SHORT: Record<string, string> = {
  Laptop: 'LAP',
  Desktop: 'DTP',
  Monitor: 'MON',
  Mouse: 'MOU',
  Keyboard: 'KB',
  Printer: 'PRT',
  SSD: 'SSD',
  Projector: 'PRJ',
  Dock: 'DCK',
  'Access Point': 'AP',
};

const NON_IT_SHORT: Record<string, string> = {
  Desk: 'DSK',
  Chair: 'CHR',
  Cabinet: 'CAB',
  Table: 'TBL',
  Whiteboard: 'WB',
  'Air Conditioner': 'AC',
};

export function categoryPrefix(category: AssetCategory) {
  return category === AssetCategory.IT ? 'IT' : 'NIT';
}

export function builtinTypesFor(category: AssetCategory): readonly string[] {
  return category === AssetCategory.IT
    ? IT_BUILTIN_TYPES
    : NON_IT_BUILTIN_TYPES;
}

export function builtinShortCode(category: AssetCategory, typeName: string) {
  const map = category === AssetCategory.IT ? IT_SHORT : NON_IT_SHORT;
  return map[typeName] ?? null;
}

export function isBuiltinType(category: AssetCategory, typeName: string) {
  return builtinTypesFor(category).some(
    (name) => name.toLowerCase() === typeName.trim().toLowerCase(),
  );
}

/** Derive a short code from a custom type name (e.g. "USB Hub" → UH, "Webcam" → WEB). */
export function deriveShortCode(typeName: string) {
  const words = typeName
    .trim()
    .split(/[\s/_-]+/)
    .map((word) => word.replace(/[^a-zA-Z0-9]/g, ''))
    .filter(Boolean);

  if (words.length === 0) return 'CUS';

  if (words.length >= 2) {
    const initials = words
      .map((word) => word[0].toUpperCase())
      .join('')
      .slice(0, 4);
    return initials || 'CUS';
  }

  const single = words[0].toUpperCase();
  if (single.length <= 4) return single;
  return single.slice(0, 3);
}

export function formatAssetCode(
  category: AssetCategory,
  shortCode: string,
  sequence: number,
) {
  const padded = String(Math.max(1, sequence)).padStart(3, '0');
  return `${categoryPrefix(category)}-${shortCode.toUpperCase()}-${padded}`;
}

export function shortCodesInUse(
  category: AssetCategory,
  customs: Array<{ shortCode: string }>,
) {
  const taken = new Set<string>();
  for (const name of builtinTypesFor(category)) {
    const code = builtinShortCode(category, name);
    if (code) taken.add(code.toUpperCase());
  }
  for (const row of customs) taken.add(row.shortCode.toUpperCase());
  return taken;
}

/** Picks a free code and records it on `taken` so the next call in the same batch stays unique. */
export function claimShortCode(taken: Set<string>, preferred: string) {
  let candidate = preferred.toUpperCase().replace(/[^A-Z0-9]/g, '') || 'CUS';
  if (candidate.length > 4) candidate = candidate.slice(0, 4);
  if (!taken.has(candidate)) {
    taken.add(candidate);
    return candidate;
  }
  for (let index = 2; index < 100; index += 1) {
    const next = `${candidate.slice(0, 3)}${index}`.slice(0, 4);
    if (!taken.has(next)) {
      taken.add(next);
      return next;
    }
  }
  const fallback = `C${Date.now().toString(36).slice(-3)}`.toUpperCase();
  taken.add(fallback);
  return fallback;
}

export function parseSequence(assetCode: string, prefix: string) {
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = assetCode.match(new RegExp(`^${escaped}(\\d+)$`, 'i'));
  if (!match) return null;
  const value = Number.parseInt(match[1], 10);
  return Number.isFinite(value) ? value : null;
}
