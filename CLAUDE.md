# Anonify

Anonymous messaging. One public link per user (`/u/<username>`); senders need no
account. Every note is scored by an in-process classifier **before** it is written
to the database. Next.js 14 App Router, MongoDB/Mongoose, NextAuth credentials +
JWT, Brevo for mail, Vercel.

A knowledge graph of this repo lives in `graphify-out/` (gitignored). For questions
about structure or call paths, query it first: `graphify query "<question>"`. Rebuild
after large changes with `/graphify . --update`.

## Invariants — breaking these has already caused outages

**Emails are stored lowercase.** `src/model/User.ts` sets `lowercase: true` and the
Zod schemas normalise too. Never query the `email` field with an unnormalised
string. Storing verbatim while looking up lowercased is what silently broke password
reset and sign-in-by-email for every account created with a capital letter. The
username is the opposite — matched verbatim, because `/u/<username>` is
case-sensitive. Existing rows are migrated with `npm run migrate:emails -- --apply`.

**`src/lib/baseUrl.ts` is the only place the app decides its own origin.** Email
links, `metadataBase`, `robots.ts`, `sitemap.ts` and the JSON-LD all go through it.
`baseUrl()` returns `undefined` rather than guessing, because a reset link built
from the wrong host burns the user's single-use, one-hour token. `siteUrl()` has a
fallback and is for SEO metadata only — never for a link in an email.

**`src/lib/moderation-model.ts` is generated.** Never hand-edit it. Retrain through
`ml/train_model.py` → `ml/export_model.py` → `ml/make_fixtures.py`, then
`npm run verify:moderation`, which fails if the TypeScript port drifts from
scikit-learn. The blocklist in `src/lib/moderate.ts` runs *before* the model, so a
blocked note can legitimately show a low probability.

**`/u/` pages are crawlable but carry `robots: noindex`.** Do not add them to
`robots.ts` `disallow` — a disallowed URL can still be indexed from inbound links,
and the crawler would never read the `noindex` that actually keeps inboxes out of
search.

**Forgot-password must answer identically whether or not the account exists.**
Every valid-input path returns the same `ALWAYS` body, including a mail-provider
failure. A 500 for a real address and a 200 for an unknown one is an account
enumeration oracle.

**Starter prompts are curated, never generated.** `src/lib/prompts.ts` holds one pool
per role. Do not propose an LLM here: it costs money per page view on a zero budget,
adds latency to the one screen that must feel instant, and makes the prompts an AI
claim to defend. Every prompt is gated by `npm run verify:prompts`, which fails if one
would be blocked by the moderation filter; a suggestion the app then refuses is the
worst kind of dead end. There is no suggestions API, because the pool ships with the
page so Shuffle costs no request. A client-side random order would trip a hydration
mismatch, which is why `rotateDaily` seeds from the day plus the username instead.

**A reported note can never identify anyone.** `src/model/Report.ts` stores the text,
the score it had, and the time — no reporter, no recipient, no IP. It is a separate
collection because reporting removes the note from the inbox, so a flag on the message
would be deleted along with the label. Never add an identifying field, and never ship
UI implying a sender can be blocked or traced: no sender identity exists to act on, and
claiming otherwise is the misrepresentation the FTC fined NGL for. Reported text is the
only in-domain training data this project has — see `ml/README.md`, and note it is
gitignored because it is real abuse sent to real users.

**A session guard must check `_id`, not just the session.** Mongoose drops an
undefined value from a filter, so `findByIdAndUpdate(undefined)` becomes a
match-anything `{}` and writes to an arbitrary account. Every authenticated route
guards `!session || !user?._id`. Today's tokens always carry `_id`, but a token
issued before that claim, or any OAuth provider added later (NextAuth gives those
`user.id`, not `user._id`), would make it live for every account at once.

**The 18+ dashboard gate is an interstitial, not access control.** No route checks
`ageConfirmedAt`, so a pre-gate account can still call the API directly and its
`/u/` link keeps accepting notes. It exists to obtain the consent record, not to
withhold the service. Do not describe it as a block, and if it ever has to be one,
the check belongs beside the session check in each route.

**Never backfill the 18+ affirmation.** `ageConfirmedAt` is evidence that a person
was actually asked. Accounts predating the sign-up gate are asked once at the
dashboard (`/api/confirm-age`, which only sets the field when it is absent, so a
real date is never overwritten). A migration that stamped them in bulk would
invent a consent nobody gave, which is the kind of record regulators act on.

**Account deletion removes everything attributable, and nothing else.**
`/api/delete-account` needs the session *and* a password re-entry, because a valid
session can outlive its account and an unattended laptop must not be enough. It reads
the username and email before deleting (they are gone with the document), removes the
`User` document — notes are embedded, so the inbox goes with it — then best-effort
purges the rate-limit buckets keyed to that username, email and id. Two things are
deliberately kept: reported note text, which carries no identifier so there is nothing
to attribute or remove, and IP-keyed buckets, which are shared and would lift the flood
limit for whoever else is behind that address. Every authed route already 404s on a
missing user; the client signs out so it never has to.

**A spent verification code is erased, not kept.** `/api/verify-code` sets `isVerified` and
`$unset`s `verifyCode`/`verifyCodeExpiry` in one atomic update, because the Privacy Policy
publishes that code's lifetime as a fact. Both fields are therefore *optional* in
`src/model/User.ts` — marking them `required` again would break password reset, which calls
`user.save()` on an account that has already verified. The route answers an already-verified
account with success *before* it looks at the code: the code is gone, so a refresh or a second
click on the email link would otherwise read as a wrong code, then after an hour as an expired
one, and `/api/resend-code` only answers unverified accounts — a dead end with no way out of it.

**Every public endpoint is rate limited, including the two that only read.**
`check-username-unique` and `moderation-demo` write nothing, but uncapped the first
enumerates every account on the service and the second runs the classifier on arbitrary text
in the same process that handles real sends. Both are keyed `*:ip:*`, which is the segment
`tests/verify-ratelimit-keys.mjs` uses to tell a shared bucket from an account-scoped one —
so an IP-keyed key must always carry it, or the deletion purge guard will demand it be
purged on account deletion.

**Writes to the `messages` array must be atomic.** Use `$push`, never
load-append-`save()`: two notes arriving at once raced on the in-memory array and
one was lost.

## Commands

```bash
npm run dev                 # development server
npm run build && npm start  # production build and server
npm run lint                # ESLint
npm run verify:moderation   # TypeScript model vs scikit-learn parity (307 fixtures)
npm run verify:prompts      # every starter prompt is sendable and unblocked
npm run verify:share        # WhatsApp link encoding
npm run verify:baseurl      # origin resolution
npm run verify:ratelimit-keys # every account-scoped bucket is in the deletion purge list
npm run export:reports      # reported notes -> ml/reported.csv; add -- --write to save
npm run test:e2e            # end-to-end API checks against a running server (prints its total)
npm run migrate:emails      # report mixed-case emails; add -- --apply to write
```

`npm run test:e2e` **writes to the database in `.env`**, sends real email, and
deletes the accounts it creates. Never point it at a database with real users; it
refuses to start if the database holds any account whose name it did not generate.

On Windows, stop the server before `npm run build` — a running `next start` holds
`.next` open and the build can land incomplete.

## Conventions

- Zod schemas in `src/schemas/` are shared by the forms and the API routes. Public
  endpoints validate server-side regardless of what the form does.
- Rate limiting is MongoDB-backed (`src/lib/rateLimit.ts`) because in-memory
  counters cannot work across serverless instances. It fails **open**. Pass
  `{ consume: false }` to check a budget without spending it.
- `await request.json()` throws on a malformed body — always wrap it and return 400.
- Non-trivial logic leaves one runnable check behind, in `tests/e2e.sh` for routes
  or `ml/verify_port.mjs` for the classifier.
