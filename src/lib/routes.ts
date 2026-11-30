/**
 * SafeSteps Route Identification Utilities
 * Ensures crisp boundary separation between marketing landing pages,
 * interactive app shells (patient portal, clinician review, admin console),
 * and emergency dispatch.
 */

export const APP_SHELL_PREFIXES = [
  '/chat',
  '/reports',
  '/profile',
  '/medicines',
  '/trends',
  '/check-ins',
  '/history',
  '/settings',
  '/summary',
  '/admin',
  '/clinician',
] as const;

/**
 * Returns true if the pathname belongs to an interactive application portal
 * (patient portal, admin console, or clinician review workspace).
 */
export function isAppShellRoute(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return APP_SHELL_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix + '/')
  );
}

/**
 * Returns true if the pathname is the emergency dispatch screen.
 */
export function isEmergencyRoute(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return pathname === '/emergency' || pathname.startsWith('/emergency/');
}

/**
 * Returns true if the pathname is the standalone multilingual About page.
 */
export function isAboutRoute(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return pathname === '/about' || pathname.startsWith('/about/');
}
