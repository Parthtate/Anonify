// Pins the rate-limit key and pattern building used by account deletion.
//
// This exists because the failure mode is silent: a mis-escaped email produces a
// pattern that matches nothing, the purge removes nothing, and the caller still
// gets a 200. Over-matching is the worse direction — it would delete another
// account's buckets, lifting their flood protection.
//
// Run: npm run verify:ratelimit-keys
import assert from 'node:assert/strict';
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
    `${keys[0]}:notanumber`,
    `prefix${keys[0]}:1`,
  ]) {
    assert.ok(!re.test(foreign), `over-matched: ${foreign}`);
  }
}

// Casing is not cosmetic: sign-in lowercases the identifier before keying, while
// verify-code and send-message key on the username verbatim. Getting this wrong
// purges nothing for anyone whose username has a capital in it.
const mixed = accountRateLimitKeys({
  username: 'MixedCase',
  email: 'Someone@Example.COM',
  userId: ID,
});
assert.ok(mixed.includes('signin:someone@example.com'), 'sign-in email must be lowercased');
assert.ok(mixed.includes('signin:mixedcase'), 'sign-in username must be lowercased');
assert.ok(mixed.includes('verify:MixedCase'), 'verify must keep the username verbatim');
assert.ok(mixed.includes('send:to:MixedCase'), 'send:to must keep the username verbatim');

// The shared-IP keys must never appear, whatever the account looks like.
for (const key of mixed) {
  assert.ok(!key.includes(':ip:'), `an ip-keyed bucket leaked into the purge list: ${key}`);
}

assert.equal(escapeRegex('a.b+c'), 'a\\.b\\+c');
assert.equal(escapeRegex('plain'), 'plain');

console.log(
  `OK  rate-limit keys: ${accounts.length} account shapes, 8 keys each, no over-match, casing pinned`
);
