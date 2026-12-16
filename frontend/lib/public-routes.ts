/** Routes anyone can open without a dashboard or login. They render without the staff shell. */
const PUBLIC_ROUTES = ["/bookings/public", "/onboarding"] as const;

export function isPublicRoute(path: string | null | undefined) {
  if (!path) return false;
  return PUBLIC_ROUTES.some((route) => path === route || path.startsWith(`${route}/`));
}
