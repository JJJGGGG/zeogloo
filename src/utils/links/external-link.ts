/**
 * The only links from outside the app that are followed, each with the screen it opens. Compared whole, so a
 * path, a query or another spelling is blocked. A screen to open from outside gets its link here.
 */
const ALLOWED_LINKS = new Map([
  ['/', '/'],
  ['zeogloo://', '/'],
  ['zeogloo:///', '/'],
]);

/**
 * Where a link from outside the app leads. A link that isn't allowed opens Home when it launches the app,
 * and is ignored ('') while the app is running, so an open screen stays as it is.
 */
export function redirectExternalLink({ path, initial }: { path: string; initial: boolean }): string {
  return ALLOWED_LINKS.get(path) ?? (initial ? '/' : '');
}
