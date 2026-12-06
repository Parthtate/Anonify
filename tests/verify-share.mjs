// Pins the share-link building. A mis-encoded wa.me URL fails silently — WhatsApp
// opens with a mangled or truncated message and nobody notices. Run: npm run verify:share
//
// The canvas half of src/lib/share.ts (qrCardPng) is browser-only and is not covered
// here; it needs a real document and is verified by downloading the card in a browser.
import assert from 'node:assert/strict';
import { whatsappShareUrl, canNativeShare } from '../src/lib/share.ts';

const URL_ = 'https://anonify.in/u/parth';
const TEXT = 'Send me an anonymous note:';

const built = whatsappShareUrl(URL_, TEXT);

// wa.me expects the whole message in one encoded `text` parameter.
assert.ok(built.startsWith('https://wa.me/?text='), `unexpected base: ${built}`);

// The colon, spaces and slashes must all survive as encoded bytes, or WhatsApp
// truncates the message at the first unescaped separator.
const decoded = decodeURIComponent(built.slice('https://wa.me/?text='.length));
assert.equal(decoded, `${TEXT} ${URL_}`);
assert.ok(!built.includes(' '), 'a raw space would break the URL');
assert.ok(built.includes('%3A'), 'the colon in the text must be encoded');
assert.ok(built.includes('%2F'), 'the slashes in the link must be encoded');

// A link containing a query string must not swallow the rest of the URL.
const tricky = whatsappShareUrl('https://anonify.in/u/a?b=1&c=2', TEXT);
assert.ok(!tricky.includes('&c=2'), 'an unescaped ampersand would split the parameter');
assert.equal(
  decodeURIComponent(tricky.slice('https://wa.me/?text='.length)),
  `${TEXT} https://anonify.in/u/a?b=1&c=2`
);

// Under Node there is no navigator.share, so the button must stay hidden rather than
// render and throw.
assert.equal(canNativeShare(), false, 'native share must be false without navigator.share');

console.log('OK  share: wa.me encoding (6 assertions) + native-share detection');
