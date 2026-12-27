# ANONIFY — Advancing Anonymous Communication on Social Networks Through AI-Enabled Content Moderation

Anonify is an anonymous messaging platform. You share one link, anyone can write to you
without signing in, and nothing about the sender reaches you. A trained classifier screens
every note and refuses abusive ones **before** they are stored, so most of them never reach
the recipient at all.

It addresses a real problem with anonymous inboxes: anonymity invites honesty, but it also
invites abuse. Anonify keeps the first and filters the second.

---

## 📽️ Demo

![A note typed on the send page passes through the filter at 3% likely offensive and lands in the inbox; a cruel note is stopped at 100% and stamped Never delivered.](docs/anonify-launch.gif)

https://github.com/user-attachments/assets/f4e9b7c4-548e-46cd-bec1-ebc3a68d2370

---

## 🚀 Features

- **Anonymous by design** — senders need no account; a note is its text and a timestamp, nothing else
- **Moderation before delivery** — blocked notes are rejected at send time and never written to the database
- **Transliterated abuse handling** — a blocklist covers Hindi/Marathi slurs that an English-trained model scores as harmless
- **Pause your inbox** — one switch; your link stays alive and tells senders you are not taking notes
- **Delete one note or all of them** — with confirmation, and senders are never notified
- **Password reset** — hashed, single-use, one-hour tokens over email
- **Rate limiting** — per-IP, per-recipient and per-email caps on every public endpoint
- **Case-insensitive sign-in** — addresses are normalised on write, so a capital letter never locks you out
- **18+ only** — creating an inbox requires confirming it, and the affirmation is recorded
- **Delete your account yourself** — the account, every note in it, and the rate-limit
  counters keyed to you go from the database immediately
- **Report a note** — it leaves your inbox, and its words are kept as training data for the
  next time the filter is retrained
- **Prompts that fit the inbox** — pick who writes to you and visitors get starters for that, rotated daily, so nobody faces an empty box
- **Share it where people are** — copy link, one-tap WhatsApp, the OS share sheet, and a printable QR card with your name on it

---

## 🧠 How the moderation works

Notes are scored by **TF-IDF + logistic regression**, trained on roughly 160,000 labelled
Wikipedia comments (Jigsaw Toxic Comment Classification Challenge).

Training happens offline in **Python** (`ml/train_model.py`). The fitted weights are then
exported to a TypeScript module (`ml/export_model.py` → `src/lib/moderation-model.ts`), and
**inference runs inside the Next.js app in TypeScript** — there is no Python process, and no
third-party moderation API, at request time. A note never leaves the server to be judged.

`npm run verify:moderation` asserts the TypeScript implementation reproduces scikit-learn's
output exactly (307 fixtures, max probability drift ~1.75e-7).

Measured on the held-out fold by [`ml/evaluate_model.py`](ml/evaluate_model.py), which
scores the committed model rather than retraining it: **0.9663 AUC** over 31,915 rows. At
the shipped threshold of 0.7 it catches **49.4%** of toxic comments while wrongly blocking
**0.30%** of ordinary ones — deliberately tuned against punishing innocent messages. Re-run
that script to reproduce the numbers; see [`ml/README.md`](ml/README.md) for the retraining
pipeline and the known limits.

---

## 🛠️ Tech stack

| Layer | Choice |
|---|---|
| Framework | Next.js 14 (App Router) with TypeScript |
| Styling | Tailwind CSS + shadcn/ui (Radix primitives) |
| Auth | NextAuth (Auth.js) — credentials provider, JWT sessions |
| Database | MongoDB Atlas via Mongoose |
| Email | Brevo transactional API with React Email templates |
| Moderation | scikit-learn offline → TypeScript inference in-app |
| Hosting | Vercel |

---

## ⚙️ Running it locally

```bash
git clone https://github.com/Parthtate/Anonify.git
cd Anonify
npm install
cp .env.example .env     # then fill in the values below
npm run dev              # http://localhost:3000
```

### Environment variables

| Variable | What it is |
|---|---|
| `MONGODB_URI` | MongoDB connection string, including the database name |
| `NEXTAUTH_SECRET` | Any long random string (`openssl rand -hex 32`) |
| `NEXTAUTH_URL` | `http://localhost:3000` locally; the deployed URL in production |
| `BREVO_API_KEY` | Brevo **API key** (starts `xkeysib-`, not the SMTP key) |
| `BREVO_SENDER_EMAIL` | A sender address verified in Brevo |
| `E2E_EMAIL` | Inbox the test suite signs up with. Optional; falls back to `BREVO_SENDER_EMAIL` |

`NEXTAUTH_URL` must be the real origin in production — password-reset and verification
links are built from it. If it is unset, `src/lib/baseUrl.ts` falls back to Vercel's
`VERCEL_URL` so a preview deploy still sends working links; it never guesses a host for
an email link, because a dead URL costs the user their single-use token.

Keep `E2E_EMAIL` pointed at a mailbox you can actually read. Once `BREVO_SENDER_EMAIL`
is a no-reply address on an authenticated domain, the suite signing up as the sender
would bounce on every run and cost that domain sending reputation.

### Scripts

```bash
npm run dev                 # development server
npm run build && npm start  # production build and server
npm run lint                # ESLint
npm run verify:moderation   # TypeScript model vs scikit-learn parity
npm run verify:baseurl      # origin resolution: NEXTAUTH_URL, VERCEL_URL, localhost
npm run verify:share        # WhatsApp link encoding
npm run verify:ratelimit-keys  # account-deletion purge keys and pattern
npm run verify:prompts      # every starter prompt is sendable and unblocked
npm run export:reports      # summarise reported notes; add -- --write for the CSV
npm run test:e2e            # end-to-end API checks against a running server (prints its total)
npm run migrate:emails      # report mixed-case stored emails; add -- --apply to fix
```

`npm run test:e2e` writes to the database in `.env` and removes the accounts it creates.
Never point it at a database with real users; it refuses to start if it finds one.

> On Windows, stop the server before `npm run build` — a running `next start` holds `.next`
> open and the build can land incomplete.

---

## 📁 Project layout

```
src/
├── app/
│   ├── page.tsx              Landing page (adapts to the signed-in user)
│   ├── (app)/dashboard/      Inbox: notes, accept toggle, delete
│   ├── (auth)/               Sign in, sign up, verify, forgot/reset password
│   ├── u/[username]/         Public page where notes are written
│   └── api/                  Route handlers
├── components/               UI, shared header, compose form, message card, share card
├── lib/
│   ├── moderate.ts           The classifier: TF-IDF + logistic regression + blocklist
│   ├── moderation-model.ts   Generated weights — do not edit by hand
│   ├── rateLimit.ts          Fixed-window limiter backed by MongoDB
│   ├── baseUrl.ts            The single source of the app's own origin
│   ├── share.ts              WhatsApp link, OS share sheet, QR card PNG
│   ├── prompts.ts            Starter prompts per role, and the daily rotation
│   └── dbConnect.ts          Cached Mongoose connection
├── model/                    Mongoose schemas (User, RateLimit, Report)
├── schemas/                  Zod validation shared by forms and API routes
└── app/(legal)/              Terms of Use and Privacy Policy
ml/                           Training, export and verification (see ml/README.md)
scripts/normalize-emails.mjs  One-off migration for emails stored before normalisation
tests/e2e.sh                  End-to-end API suite
emails/                       React Email templates
```

---

## 👨‍💻 Project Team

- **Siddhesh Mengade**
- **Shraddha Patil**
- **Parth Tate**
- **Pranjali Chopade**

**Project Guide**: Prof. Snehal Jagtap

Department of Computer Engineering,
Genba Sopanrao Moze College of Engineering,
Balewadi, Pune 411045

> Developed as part of our final year engineering curriculum under the guidance of
> Prof. Snehal Jagtap.
