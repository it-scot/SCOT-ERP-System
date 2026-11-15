/**
 * Resolve fullName (required) with optional first/last.
 * Missing first/last are derived from fullName:
 * firstName = first word, lastName = last word only.
 */
export function resolveNameParts(input: {
  fullName: string;
  firstName?: string | null;
  lastName?: string | null;
}): { fullName: string; firstName: string | null; lastName: string | null } {
  const fullName = input.fullName.trim().replace(/\s+/g, ' ');
  if (!fullName) {
    throw new Error('fullName is required');
  }

  const providedFirst = input.firstName?.trim() || null;
  const providedLast = input.lastName?.trim() || null;

  if (providedFirst && providedLast) {
    return {
      fullName,
      firstName: providedFirst,
      lastName: providedLast,
    };
  }

  const parts = fullName.split(' ').filter(Boolean);
  const derivedFirst = parts[0] ?? null;
  const derivedLast =
    parts.length > 1 ? (parts[parts.length - 1] ?? null) : null;

  return {
    fullName,
    firstName: providedFirst ?? derivedFirst,
    lastName: providedLast ?? derivedLast,
  };
}
