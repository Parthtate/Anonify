#!/usr/bin/env node
/**
 * Exports reported notes as labelled training data.
 *
 *   node ml/export_reports.mjs            # summary only, writes nothing
 *   node ml/export_reports.mjs --write    # writes ml/reported.csv
 *
 * These are real examples of abuse the classifier let through, in the mix of English,
 * Hindi and Marathi this app actually receives — which is exactly what the public
 * Jigsaw corpus does not contain. Feeding them back is the point of the report button.
 *
 * The output is NOT committed. It contains the abusive text users reported, and
 * the root .gitignore keeps it out of the repository.
 *
 * After writing it:  python ml/train_model.py  (picks reported.csv up automatically)
 *                    python ml/export_model.py && python ml/make_fixtures.py
 *                    npm run verify:moderation && npm run verify:prompts
 */
import fs from 'node:fs';
import mongoose from 'mongoose';

const WRITE = process.argv.includes('--write');
const OUT = new URL('reported.csv', import.meta.url);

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

/** Minimal RFC 4180 field: quote always, double any embedded quote. */
const csvField = (value) => `"${String(value).replace(/"/g, '""')}"`;

await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
const reports = await mongoose.connection
  .collection('reports')
  .find({}, { projection: { content: 1, score: 1, reportedAt: 1 } })
  .toArray();

if (reports.length === 0) {
  console.log('No reports yet. Nothing to export.');
  await mongoose.disconnect();
  process.exit(0);
}

// Several people reporting the same forwarded note is one lesson, not ten.
const unique = new Map();
for (const row of reports) {
  const text = String(row.content ?? '').trim();
  if (!text) continue;
  const existing = unique.get(text);
  if (!existing || Number(row.score ?? 0) < existing.score) {
    unique.set(text, { text, score: Number(row.score ?? 0), count: (existing?.count ?? 0) + 1 });
  } else {
    existing.count += 1;
  }
}

const rows = [...unique.values()];
const missedBadly = rows.filter((r) => r.score < 0.2).length;
const nearMiss = rows.filter((r) => r.score >= 0.4).length;

console.log(`${reports.length} report(s), ${rows.length} unique note(s)\n`);
console.log(`  scored under 20%  : ${missedBadly}  (vocabulary gap - the model had no idea)`);
console.log(`  scored 40% or more: ${nearMiss}  (threshold gap - it was suspicious already)`);
console.log(`  duplicates folded : ${reports.length - rows.length}\n`);

for (const row of [...rows].sort((a, b) => a.score - b.score).slice(0, 10)) {
  console.log(`  ${String(Math.round(row.score * 100)).padStart(3)}%  ${row.text.slice(0, 68)}`);
}

if (WRITE) {
  // Column names match ml/train.csv so train_model.py can concatenate them directly.
  const csv = ['comment_text,toxic', ...rows.map((r) => `${csvField(r.text)},1`)].join('\n') + '\n';
  fs.writeFileSync(OUT, csv, 'utf8');
  console.log(`\nWrote ${rows.length} row(s) to ${OUT.pathname.replace(/^\//, '')}`);
  console.log('Next: python ml/train_model.py');
} else {
  console.log('\nNothing written. Re-run with --write to produce ml/reported.csv.');
}

await mongoose.disconnect();
