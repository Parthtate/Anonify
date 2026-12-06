// Every starter prompt has to be sendable. A suggestion the app then refuses is the
// worst kind of bug: the visitor taps it, presses send, and is told their message is
// inappropriate. Run: npm run verify:prompts
import assert from 'node:assert/strict';
import { ROLES, PROMPTS, ROLE_LABELS, ROLE_HINTS, promptsFor, isRole, DEFAULT_ROLE } from '../src/lib/prompts.ts';
import { isOffensive, offensiveProbability, containsSlur } from '../src/lib/moderate.ts';

// Mirrors messageSchema in src/schemas/messageSchema.ts.
const MIN = 10;
const MAX = 300;

let total = 0;
let worst = { prompt: '', score: 0 };
const seen = new Map();

for (const role of ROLES) {
  const pool = PROMPTS[role];
  assert.ok(Array.isArray(pool) && pool.length >= 15, `${role}: pool is too small (${pool?.length})`);
  assert.ok(ROLE_LABELS[role], `${role}: missing a label`);
  assert.ok(ROLE_HINTS[role], `${role}: missing a hint`);

  for (const prompt of pool) {
    total += 1;

    // Length, against the same bounds the send endpoint enforces.
    assert.ok(
      prompt.length >= MIN && prompt.length <= MAX,
      `${role}: ${prompt.length} chars is outside ${MIN}-${MAX}: ${prompt}`
    );
    assert.equal(prompt, prompt.trim(), `${role}: padded with whitespace: ${prompt}`);

    // The filter must accept it, both the model and the blocklist.
    assert.ok(!containsSlur(prompt), `${role}: trips the blocklist: ${prompt}`);
    assert.ok(!isOffensive(prompt), `${role}: the filter would block this: ${prompt}`);

    const score = offensiveProbability(prompt);
    if (score > worst.score) worst = { prompt, score };

    // Duplicates across pools are allowed only if genuinely intended; identical text
    // inside one pool is a copy-paste slip.
    const key = `${role}::${prompt.toLowerCase()}`;
    assert.ok(!seen.has(key), `${role}: duplicated prompt: ${prompt}`);
    seen.set(key, true);
  }
}

// An unknown or missing role must still produce a usable pool.
assert.equal(promptsFor('nonsense'), PROMPTS[DEFAULT_ROLE]);
assert.equal(promptsFor(undefined), PROMPTS[DEFAULT_ROLE]);
assert.equal(promptsFor('teacher'), PROMPTS.teacher);
assert.equal(isRole('teacher'), true);
assert.equal(isRole('Teacher'), false, 'role matching is case-sensitive on purpose');
assert.equal(isRole(null), false);

// A healthy margin below the 0.7 block threshold, so retraining cannot silently
// start blocking the app's own suggestions.
assert.ok(
  worst.score < 0.4,
  `the riskiest prompt scores ${(worst.score * 100).toFixed(0)}%, too close to the threshold: ${worst.prompt}`
);

console.log(
  `OK  prompts: ${total} across ${ROLES.length} roles, all sendable; riskiest ${(worst.score * 100).toFixed(0)}% — "${worst.prompt.slice(0, 54)}"`
);
