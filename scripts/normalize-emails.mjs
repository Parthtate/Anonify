#!/usr/bin/env node
/**
 * One-off migration: lowercase every stored email address.
 *
 *   node scripts/normalize-emails.mjs            # report only, changes nothing
 *   node scripts/normalize-emails.mjs --apply    # write the changes
 *
 * Why this is needed: sign-up used to store the address exactly as typed while
 * every lookup searched for the lowercase form. Any account created with a capital
 * letter in its email could not reset its password or sign in by email. The code
 * now normalises on write, but rows written before that still carry the old casing.
 *
 * Safe to run more than once — rows already lowercase are skipped.
 *
 * Collisions are reported, never merged. If Me@x.com and me@x.com both exist they
 * are two separate accounts (the unique index is case-sensitive), and deciding
 * which one survives is not a script's call.
 */
import fs from 'node:fs';
import mongoose from 'mongoose';

const APPLY = process.argv.includes('--apply');

const env = Object.fromEntries(
  fs
    .readFileSync(new URL('../.env', import.meta.url), 'utf8')
    .split(/\r?\n/)
    .filter((line) => line.includes('=') && !line.trimStart().startsWith('#'))
    .map((line) => [line.slice(0, line.indexOf('=')).trim(), line.slice(line.indexOf('=') + 1).trim()])
);

const uri = process.env.MONGODB_URI || env.MONGODB_URI;
if (!uri) {
  console.error('MONGODB_URI not found in the environment or .env');
  process.exit(1);
}

await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
const users = mongoose.connection.collection('users');

// Only rows whose stored address differs from its lowercase form.
const stale = await users
  .find({ $expr: { $ne: ['$email', { $toLower: '$email' }] } }, { projection: { email: 1, username: 1, isVerified: 1 } })
  .toArray();

console.log(`${APPLY ? 'APPLY' : 'DRY RUN'} — ${stale.length} address(es) need normalising\n`);

if (stale.length === 0) {
  console.log('Nothing to do. Every stored email is already lowercase.');
  await mongoose.disconnect();
  process.exit(0);
}

// A target that already belongs to a different row cannot be written without
// violating the unique index.
let normalised = 0;
const collisions = [];

for (const row of stale) {
  const target = String(row.email).trim().toLowerCase();
  const taken = await users.findOne(
    { email: target, _id: { $ne: row._id } },
    { projection: { username: 1 } }
  );

  if (taken) {
    collisions.push({ username: row.username, from: row.email, to: target, conflictsWith: taken.username });
    continue;
  }

  console.log(`  @${row.username}: ${row.email} -> ${target}${row.isVerified ? '' : '  (unverified)'}`);
  if (APPLY) {
    await users.updateOne({ _id: row._id }, { $set: { email: target } });
    normalised += 1;
  }
}

if (collisions.length) {
  console.log(`\n${collisions.length} collision(s) SKIPPED — two accounts differ only by case:`);
  for (const c of collisions) {
    console.log(`  @${c.username} (${c.from}) would collide with @${c.conflictsWith}`);
  }
  console.log('\nDecide which account keeps the address, remove or change the other, then re-run.');
}

console.log(
  APPLY
    ? `\nDone. ${normalised} updated, ${collisions.length} skipped.`
    : `\nNothing was written. Re-run with --apply to make these ${stale.length - collisions.length} change(s).`
);

await mongoose.disconnect();
