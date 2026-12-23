/**
 * Display name for UI / notifications: First + Last (falls back to fullName).
 * Keep User.fullName in the database; only use it as fallback when first/last are blank.
 */
export function formatPersonName(user: {
  firstName?: string | null;
  lastName?: string | null;
  fullName?: string | null;
}) {
  const short = [user.firstName, user.lastName]
    .filter(Boolean)
    .join(' ')
    .trim();
  return short || user.fullName?.trim() || 'Staff';
}

/** Minimal Prisma select for nested people (lists, authors, assignees). */
export const personNameSelect = {
  id: true,
  fullName: true,
  firstName: true,
  lastName: true,
} as const;
