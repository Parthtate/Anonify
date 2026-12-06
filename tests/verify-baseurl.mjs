// The origin helper decides every email link and every canonical URL, so its
// branches are pinned here. Run: npm run verify:baseurl
import assert from 'node:assert/strict';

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

// Nothing set: undefined for links, fallback only for SEO metadata.
await withEnv({}, ({ baseUrl, siteUrl, emailAssetOrigin }) => {
  assert.equal(baseUrl(), undefined);
  assert.equal(siteUrl(), 'https://anonify.in');
  assert.equal(emailAssetOrigin(), undefined);
});

// Local development: the origin is usable for links on this machine, but no inbox
// can fetch an image from it, so the template draws the lettered mark instead.
for (const local of ['http://localhost:3000', 'http://127.0.0.1:3000', 'http://localhost']) {
  await withEnv({ NEXTAUTH_URL: local }, ({ baseUrl, emailAssetOrigin }) => {
    assert.equal(baseUrl(), local);
    assert.equal(emailAssetOrigin(), undefined, `${local} must not be used as an image origin`);
  });
}

// A real host that merely contains "localhost" is not local.
await withEnv({ NEXTAUTH_URL: 'https://localhost.anonify.in' }, ({ emailAssetOrigin }) => {
  assert.equal(emailAssetOrigin(), 'https://localhost.anonify.in');
});

console.log('OK  baseUrl: 9 cases (precedence, Vercel fallback, unset, localhost variants)');
