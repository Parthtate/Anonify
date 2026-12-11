// Pins the rate-limit key and pattern building used by account deletion.
//
// Two failure modes, both silent:
//  - a mis-escaped email produces a pattern that matches nothing, so the purge
//    removes nothing and the caller still gets a 200;
//  - a new route adds an account-scoped key and nobody adds it to the purge list,
//    so a bucket holding a username or an email survives a deletion. That is not
//    hypothetical: resend:user: was added with the resend-code route and missed,
//    and only the end-to-end run caught it.
//
// Run: npm run verify:ratelimit-keys
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  accountRateLimitKeys,
  bucketPattern,
  escapeRegex,
} from '../src/lib/rateLimitKeys.ts';

const ID = '507f1f77bcf86cd799439011';

// Real shapes: dots, plus-tags, hyphens, subdomains, mixed-case usernames.
const accounts = [
  { email: 'parth.tate+test@gmail.com', username: 'parth_tate' },
  { email: 'a-b.c@sub.domain.co.in', username: 'A1_b2' },
  { email: 'plain@x.io', username: 'x' },
];

for (const { email, username } of accounts) {
  const keys = accountRateLimitKeys({ username, email, userId: ID });
  const re = new RegExp(bucketPattern(keys));

  // rateLimit() stores each bucket as `${key}:${window}`.
  for (const key of keys) {
    assert.ok(re.test(`${key}:12345`), `missed its own bucket: ${key}`);
    assert.ok(re.test(`${key}:0`), `missed window 0: ${key}`);
  }

  // Must never reach another account, or a shared IP bucket.
  for (const foreign of [
    'signin:someoneelse:1',
    `send:to:${username}x:1`,
    `verify:${username}2:1`,
    'send:ip:1.2.3.4:1',
    'signup:ip:10.0.0.1:1',
    'forgot:ip:10.0.0.1:1',
    'reset:ip:10.0.0.1:1',
    'resend:ip:10.0.0.1:1',
    `${keys[0]}:notanumber`,
    `prefix${keys[0]}:1`,
  ]) {
    assert.ok(!re.test(foreign), `over-matched: ${foreign}`);
  }
}

// Casing is not cosmetic: sign-in lowercases the identifier before keying, while
// verify-code, resend-code and send-message key on the username verbatim.
const mixed = accountRateLimitKeys({
  username: 'MixedCase',
  email: 'Someone@Example.COM',
  userId: ID,
});
assert.ok(mixed.includes('signin:someone@example.com'), 'sign-in email must be lowercased');
assert.ok(mixed.includes('signin:mixedcase'), 'sign-in username must be lowercased');
assert.ok(mixed.includes('verify:MixedCase'), 'verify must keep the username verbatim');
assert.ok(mixed.includes('send:to:MixedCase'), 'send:to must keep the username verbatim');
assert.ok(mixed.includes('resend:user:MixedCase'), 'resend must keep the username verbatim');

for (const key of mixed) {
  assert.ok(!key.includes(':ip:'), `an ip-keyed bucket leaked into the purge list: ${key}`);
}

assert.equal(escapeRegex('a.b+c'), 'a\\.b\\+c');
assert.equal(escapeRegex('plain'), 'plain');

// --- Drift guard -----------------------------------------------------------
// Scan the source for every key any route actually writes, and fail if an
// account-scoped one is not in the purge list. A key is IP-scoped, and therefore
// deliberately excluded, only when it is keyed by address.
function tsFiles(dir) {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    return statSync(full).isDirectory() ? tsFiles(full) : full.endsWith('.ts') ? [full] : [];
  });
}

const written = new Set();
for (const file of tsFiles('src')) {
  const source = readFileSync(file, 'utf8');
  for (const [, key] of source.matchAll(/rateLimit\(\s*`([^`]+)`/g)) {
    written.add(key.replace(/\$\{[^}]*\}/g, '<v>'));
  }
}
assert.ok(written.size > 0, 'found no rateLimit() keys at all — the scan regex is wrong');

const covered = new Set(
  accountRateLimitKeys({ username: '<v>', email: '<v>', userId: '<v>' }).map((k) =>
    k.replace('<v>'.toLowerCase(), '<v>')
  )
);
const missing = [...written].filter((k) => !k.includes(':ip:') && !covered.has(k));

assert.deepEqual(
  missing,
  [],
  `account-scoped rate-limit key(s) written by a route but never purged on account ` +
    `deletion: ${missing.join(', ')}. Add them to accountRateLimitKeys().`
);

console.log(
  `OK  rate-limit keys: ${accounts.length} account shapes, ${accounts[0] && accountRateLimitKeys({ username: 'u', email: 'e@x.io', userId: ID }).length} keys each, ` +
    `no over-match, casing pinned, ${written.size} source keys all accounted for`
);
