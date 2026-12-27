// The origin helper decides every email link and every canonical URL, so its
// branches are pinned here. Run: npm run verify:baseurl
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { MARK_FILL, MARK_HAIRLINES } from '../src/lib/mark.ts';

const MOD = '../src/lib/baseUrl.ts';

async function withEnv(env, fn) {
  const saved = { ...process.env };
  for (const key of ['NEXTAUTH_URL', 'VERCEL_URL']) delete process.env[key];
  Object.assign(process.env, env);
  try {
    // Cache-busted so each case re-reads process.env at call time.
    const mod = await import(`${MOD}?${Math.random()}`);
    await fn(mod);
  } finally {
    process.env = saved;
  }
}

// NEXTAUTH_URL wins, and a trailing slash never doubles up in a built URL.
await withEnv({ NEXTAUTH_URL: 'https://anonify.in/' }, ({ baseUrl, siteUrl, emailAssetOrigin }) => {
  assert.equal(baseUrl(), 'https://anonify.in');
  assert.equal(siteUrl(), 'https://anonify.in');
  assert.equal(emailAssetOrigin(), 'https://anonify.in');
});

// A preview deploy with no NEXTAUTH_URL still sends working links.
await withEnv({ VERCEL_URL: 'anonify-git-main.vercel.app' }, ({ baseUrl }) => {
  assert.equal(baseUrl(), 'https://anonify-git-main.vercel.app');
});

// NEXTAUTH_URL takes precedence over the Vercel host.
await withEnv(
  { NEXTAUTH_URL: 'https://anonify.in', VERCEL_URL: 'anonify-git-main.vercel.app' },
  ({ baseUrl }) => assert.equal(baseUrl(), 'https://anonify.in')
);

// Nothing set: undefined for links, fallback for SEO metadata and email images.
await withEnv({}, ({ baseUrl, siteUrl, emailAssetOrigin }) => {
  assert.equal(baseUrl(), undefined);
  assert.equal(siteUrl(), 'https://anonify.in');
  assert.equal(emailAssetOrigin(), 'https://anonify.in');
});

// Local development: the origin is usable for links on this machine, but no inbox
// can fetch an image from it, so email images load from the live site instead. The
// invariant that matters is that a localhost URL never reaches an inbox.
for (const local of ['http://localhost:3000', 'http://127.0.0.1:3000', 'http://localhost']) {
  await withEnv({ NEXTAUTH_URL: local }, ({ baseUrl, emailAssetOrigin }) => {
    assert.equal(baseUrl(), local);
    assert.equal(emailAssetOrigin(), 'https://anonify.in', `${local} must not be an image origin`);
    assert.ok(!/localhost|127\.0\.0\.1/.test(emailAssetOrigin()), 'never a local image origin');
  });
}

// A real host that merely contains "localhost" is not local.
await withEnv({ NEXTAUTH_URL: 'https://localhost.anonify.in' }, ({ emailAssetOrigin }) => {
  assert.equal(emailAssetOrigin(), 'https://localhost.anonify.in');
});

// The emails' logo must be a file this deploy serves, and the favicon must be the same mark.
const root = new URL('../', import.meta.url);
const logo = readFileSync(new URL('emails/BrandMark.tsx', root), 'utf8').match(
  /src=\{`\$\{baseUrl\}\/([^`]+)`\}/
)?.[1];
assert.ok(logo && existsSync(new URL(`public/${logo}`, root)), `public/${logo} is missing`);
const icon = readFileSync(new URL('src/app/icon.svg', root), 'utf8');
assert.ok(icon.includes(MARK_FILL) && icon.includes(MARK_HAIRLINES), 'icon.svg differs from mark.ts');

console.log('OK  baseUrl: 9 cases (precedence, Vercel fallback, unset, localhost variants), email logo file, favicon');
