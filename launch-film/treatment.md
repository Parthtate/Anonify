# Treatment · B · Through the filter

> **Current cut (v5, 20.6 s).** The plan below is the first build; the film now runs one bar earlier.
> Music starts one bar into the track, so the film's bar lines are 0.51 + n × 1.983 s:
> Send 2.49 · first note lands 4.47 (burst) · blocked note 6.46, hits the glass 7.45 · stamp 8.44, music
> dips to 10.42 · hero note 10.42 · words 12.40 (peak) · end card 16.37 · anonify.in 18.35 (landing).
> Since v4: macro cuts on the typing and on Send, one verdict meter in a fixed place for every note (fills
> to the app's own score, clay past the 0.7 threshold), six notes instead of four, a floor, a scan line on
> the glass, a clay wash on the block. The previous version's source is in `tools/v4/`.
> Same composition renders square (`data-height="1080"`) or as a 9:16 story (`data-height="1920"`).

**Format** 1080×1080 (and 1080×1920 for stories), for a LinkedIn feed, WhatsApp / Instagram stories and the README. No narration: music + effects.
**Message** One link, anyone can write to you, and every note is scored before it is stored: the kind
ones arrive, the cruel one never does.
**Track** Warm Luminance (`om music`, default library, licence in the package's `music/LICENSE.md`),
121 bpm, F#m, bar ≈ 1.983 s, beat ≈ 0.496 s. Its own 2-bar intro is kept (quiet, 0.5–4.47 s); its
first lift is bar 2 at 4.47 s, which is where the note is sent.

## Rhythm sheet (route: hybrid: one camera through one world, a montage burst inside it)

| bars (film s) | scene | camera | what lands | sound | energy |
|---|---|---|---|---|---|
| 0–2 (0–4.47) | `link` | swing reveal from close oblique on the URL `anonify.in/u/riya` (frame 0 = poster) to the send page, slow push to the note | a note types itself on @riya's real send page; counter turns olive "· ready to send"; cursor clicks Send on beat 4 of bar 1 | type, click | low → hook |
| 2–3 (4.47–6.46) | `send` | whip-follow the note along x, through the filter pane, into the inbox | note peels off the page; crosses the glass → pill **Delivered · 3% likely offensive** (beat 2); lands in the inbox on bar 3 | whoosh, pop, paper | lift |
| 3–4 (6.46–8.44) | `burst` | crane pull-back to the whole route | three more real notes stream through, one landing per beat (14%, 1%, 26%); summary counts 1→4 notes | pops | **burst** |
| 4–6 (8.44–12.40) | `blocked` | cut on bar 4 to the glass, face-on from the send side; slow drift | "you are so stupid, nobody likes you" slams into the glass (beat 2), struck through, **Blocked before delivery · 100% likely offensive**; **NEVER DELIVERED** stamp on bar 5; music dips for two beats | thud, stamp | **the stop** |
| 6–7 (12.40–14.39) | `inbox` | crane over the glass, push to the inbox's hero note | "Your laugh is unreasonably loud and I love it." held close | whoosh | rebuild |
| 7–9 (14.39–18.35) | `words` | fly right past three words standing in depth, one every 3 beats | **Anonymity. Honesty. Freedom.** (the landing page's own words) | whoosh, impact | **peak** |
| 9–end (18.35–23.4) | `end` | fly into the olive end card, flat | mark + ANONIFY, "Find out what people really think.", **anonify.in**; signature bottom corner | chime | landing |

Events per bar: 2 in `link`, 3–4 in `send`/`burst`, 2 then 0 in `blocked` (the stop is the stamp then
stillness), 1 in `inbox`, 1.5 in `words`, 3 then hold in `end`.

## Four stills
- **Hook (0.0 s):** close and oblique on the URL bar `anonify.in/u/riya`, the seal and "Write to @riya" behind it, typing begun.
- **Hero (5.4 s):** the note half through the sage glass, the olive Delivered pill popping beside it, the inbox waiting behind.
- **Densest (7.6 s):** the whole route in depth: send page, glass, inbox filling, three notes in the air.
- **End (21.5 s):** olive card, ANONIFY, the headline, anonify.in; the bottom corner free for the signature.

## Continuity chain
The same paper note travels: typed on the send page → leaves it → crosses the glass → is a card in the
inbox. The cruel note travels the same path and stops at the same glass. The camera never cuts except
on bar 4 (into the stop) and moves through the world to the end card.

## Real material and numbers
Send page, inbox, strings and colours are rebuilt from `materials/` captures and the components
(`compose-note.tsx`, `message-card.tsx`, dashboard). Every percentage is the app's own classifier output
(`tools/score-notes.mts` → `src/lib/moderate.ts`, rounded as `/api/moderation-demo` rounds it). @riya is
a demo name; no real inbox is shown.

## Departures
- 23.5 s rather than 30: the message is told by 18 s; padding to 30 would add a slide.
- Mark is the 32 px favicon glyph, kept small; the wordmark carries the end card.
