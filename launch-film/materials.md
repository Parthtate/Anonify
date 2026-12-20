# Anonify launch film — materials

Collected 2026-12-20 from the running app (`next dev`, current code) with headless Chrome at 2x.
Every string, colour and font below is the product's own; nothing here is invented.

## Files in materials/

| File | What | Source |
|---|---|---|
| logo-32.png | The calligraphic "A" mark, 32x32, black on transparent | `public/logo.png` (the only artwork that exists; recovered from the original favicon) |
| home-desktop.png | Landing hero at 1440x900 | `/` |
| home-desktop-long.png | Whole landing page at 1440x2600 | `/` |
| home-520.png | Landing at phone-ish width | `/` |
| send-desktop.png / send-520.png | Public send page (redesigned: seal monogram, ruled note paper, prompt slips) | `/u/sam` (the owner's own test account; public page, no private data) |
| sign-up-520.png | Sign-up form | `/sign-up` |

Phone captures are 520 px wide: headless Chrome on Windows will not lay a page out narrower than
504 px, so 390-px captures came out cropped. Not a site bug.

## Brand

- Palette (`tailwind.config.js`): olive `#51602E` (header, primary dark), moss `#657B3D`, sage `#B3C186`,
  leaf `#D5DCBC` (borders), paper `#EEF1E4`, clay `#BC6C25` / clay-dark `#9E5A20` (CTA, stamp),
  page `#FAFAF9` (stone-50), ink `#1C1917` (stone-900), note paper `#FDFCF6`.
- Type: Playfair Display 700 (display, notes), Inter (UI).
- Wordmark: "ANONIFY" in Playfair Display, uppercase, cream on olive, beside the mark.

## Real words (from the live landing page)

- Headline: "Find out what people really think."
- Tags: "Anonymity." "Honesty." "Freedom."
- Sub: "Share one link. Anyone can write to you without signing in, and nothing about them reaches you.
  Most of the cruelty never arrives — a trained filter catches it at the door."
- Filter demo: "Go on — try to sneak something past it" · "Delivered · 3% likely offensive"
- Example notes (the site labels them "Examples, not real notes"):
  "You're the reason I started running again. Thank you." · "Your laugh is unreasonably loud and I love it." ·
  "I've had a crush on you since first year. That's all. Bye." · "You explain things better than our professor does." ·
  "Tell your mum her samosas genuinely changed my life."
- Blocked example: ~~"you are so stupid, nobody likes you"~~ "BLOCKED — NEVER DELIVERED"
- Steps: "Claim your link" · "Share it anywhere" · "Read what arrives"
- Sharing: "WhatsApp, in one tap" · "Instagram, in two" · "A QR code for the real world"
- Safety: "Senders stay unknown" · "Filtered before delivery" · "Pause whenever" · "Your inbox, your rules"
- Send page: "Write to @name" · "No sign-in needed, and your name is never attached." · "Steal one of these" ·
  stamped "SENT" · "On its way to @name"

## Not available

- A logo larger than 32 px. On screen it can only be used small; a larger original would let the end card use the mark big.
- The signed-in dashboard and settings drawer (need an account session). They can be rebuilt in code from
  `src/app/(app)/dashboard/page.tsx` and `src/components/settings-drawer.tsx`, which hold their exact text and classes.
- No footage, voice or music of the product's own.

## Observed while capturing

- The header mark renders black on the olive header (the `light` inversion is not applied there), so it
  reads poorly. On olive grounds in the film it should be shown inverted (cream).
