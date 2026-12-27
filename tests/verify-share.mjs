// Pins the share-link building. A mis-encoded WhatsApp URL fails silently — WhatsApp
// opens with a mangled or truncated message and nobody notices. Run: npm run verify:share
//
// The canvas half of src/lib/share.ts (qrCardPng) is browser-only and is not covered
// here; it needs a real document and is verified by downloading the card in a browser.
import assert from 'node:assert/strict';
import {
  whatsappShareUrl,
  canNativeShare,
  canShareFiles,
  sharesFileWithText,
} from '../src/lib/share.ts';

const URL_ = 'https://anonify.in/u/parth';
// Same shape as SHARE_TEXT in src/components/share-card.tsx: emoji at both ends, and a colon.
const TEXT = '🤫 Send me an anonymous note: no sign-in 👇';

const built = whatsappShareUrl(URL_, TEXT);

// Not wa.me, whose redirect turns every emoji into U+FFFD. WhatsApp expects the whole
// message in one encoded `text` parameter.
assert.ok(built.startsWith('https://api.whatsapp.com/send?text='), `unexpected base: ${built}`);

// The colon, spaces and slashes must all survive as encoded bytes, or WhatsApp
// truncates the message at the first unescaped separator.
const decoded = decodeURIComponent(built.slice('https://api.whatsapp.com/send?text='.length));
assert.equal(decoded, `${TEXT}\n${URL_}`, 'emoji and the line break must round-trip');
assert.ok(built.includes('%F0%9F%A4%AB'), 'an emoji must go out as its UTF-8 bytes');
assert.ok(built.includes('%0A'), 'the link must sit on its own line');
assert.ok(!built.includes(' '), 'a raw space would break the URL');
assert.ok(built.includes('%3A'), 'the colon in the text must be encoded');
assert.ok(built.includes('%2F'), 'the slashes in the link must be encoded');

// A link containing a query string must not swallow the rest of the URL.
const tricky = whatsappShareUrl('https://anonify.in/u/a?b=1&c=2', TEXT);
assert.ok(!tricky.includes('&c=2'), 'an unescaped ampersand would split the parameter');
assert.equal(
  decodeURIComponent(tricky.slice('https://api.whatsapp.com/send?text='.length)),
  `${TEXT}\nhttps://anonify.in/u/a?b=1&c=2`
);

// Under Node there is no navigator.share, so the button must stay hidden rather than
// render and throw.
assert.equal(canNativeShare(), false, 'native share must be false without navigator.share');
assert.equal(canShareFiles(), false, 'file share must be false without navigator.canShare');

// The card goes out with its caption everywhere except WebKit, which drops one or the other.
const UA = {
  iphoneSafari:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  iphoneChrome:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
  macSafari:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  androidChrome:
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  samsung:
    'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36',
  androidFirefox: 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0',
};
for (const name of ['iphoneSafari', 'iphoneChrome', 'macSafari']) {
  assert.equal(sharesFileWithText(UA[name]), false, `${name} must share the card without a caption`);
}
for (const name of ['androidChrome', 'samsung', 'androidFirefox']) {
  assert.equal(sharesFileWithText(UA[name]), true, `${name} must keep the caption`);
}

console.log('OK  share: WhatsApp encoding with emoji (9 assertions) + share detection + caption rule (6 browsers)');
