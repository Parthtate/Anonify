/**
 * The one place the app decides what origin it is served from.
 *
 * Five call sites used to read NEXTAUTH_URL and strip the trailing slash
 * themselves, which meant five chances to disagree — and a reset link built
 * from the wrong origin is a link that silently does not work.
 */

/** Last-resort origin for SEO metadata only. Never used to build an email link. */
const FALLBACK_ORIGIN = 'https://anonify.in';

/**
 * The real origin, or undefined when it cannot be known.
 *
 * Returns undefined rather than guessing: a verification or reset link sent to
 * the wrong host is worse than an email we refuse to send, because the user
 * burns their one-hour token on a dead URL.
 */
export function baseUrl(): string | undefined {
  const explicit = process.env.NEXTAUTH_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, '');

  // Vercel always sets this, with no scheme. It is the deployment-specific host
  // rather than the production domain, so it is only a fallback — correct links
  // on a preview deploy beat no links at all.
  const vercel = process.env.VERCEL_URL?.trim();
  if (vercel) return `https://${vercel.replace(/\/+$/, '')}`;

  return undefined;
}

/**
 * The origin for canonical URLs, robots.txt and the sitemap, which need a string
 * and are harmless if it is stale — unlike an email link.
 */
export function siteUrl(): string {
  return baseUrl() ?? FALLBACK_ORIGIN;
}

/**
 * The origin an email's images load from. Always a public one: a localhost URL
 * resolves on the dev machine but not from anyone's inbox, so a locally sent test
 * email would show a broken image. Falling back to the live site means the logo
 * renders the same everywhere, including from a dev machine.
 *
 * This is images only. A reset *link* must never fall back — see baseUrl().
 */
export function emailAssetOrigin(): string {
  const origin = baseUrl();
  const isLocal =
    !origin || /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(origin);
  return isLocal ? FALLBACK_ORIGIN : origin;
}
