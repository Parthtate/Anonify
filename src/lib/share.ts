/**
 * Sharing mechanics for a user's inbox link.
 *
 * What is deliberately absent: per-platform buttons for Instagram and Snapchat.
 * Posting to an Instagram Story needs Android implicit intents or iOS custom URL
 * schemes through Instagram's native SDK, which a web app cannot reach — that is
 * why NGL ships an app. The honest Instagram path is the downloadable card below,
 * which the user posts and then covers with Instagram's own link sticker.
 */

import { MARK_FILL, MARK_HAIRLINES } from './mark.ts';

/**
 * WhatsApp's share endpoint, for mobile and desktop web, with the link on its own line.
 * Not the wa.me short link: its redirect to this same address replaces every emoji
 * with U+FFFD, so the message arrived with a question mark where each one was.
 */
export function whatsappShareUrl(url: string, text: string): string {
  return `https://api.whatsapp.com/send?text=${encodeURIComponent(`${text}\n${url}`)}`;
}

/** The OS share sheet exists only in a secure context, and not on most desktops. */
export function canNativeShare(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
}

/**
 * Returns false when the sheet could not be opened, and true when it was — including
 * when the person dismissed it, which arrives as an AbortError and is not a failure.
 */
export async function nativeShare(data: { title: string; text: string; url: string }) {
  if (!canNativeShare()) return false;
  try {
    await navigator.share(data);
    return true;
  } catch (error) {
    if ((error as Error)?.name === 'AbortError') return true;
    return false;
  }
}

/** Sharing an image needs Web Share Level 2; desktops without a share sheet say no. */
export function canShareFiles(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [new File([''], 'card.png', { type: 'image/png' })] })
  );
}

/**
 * Whether a shared image can carry a caption. WebKit (Safari, and every browser on an
 * iPhone) drops the image or rejects the share when text rides along with a file
 * (WebKit bugs 244408 and 251500), so there the card goes alone.
 * shortcut: user-agent sniff, because the bug cannot be feature-detected; drop it once
 * WebKit ships the fix.
 */
export function sharesFileWithText(userAgent: string): boolean {
  const webkitOnly = /AppleWebKit/.test(userAgent) && !/Chrome|Chromium|Android/.test(userAgent);
  return !webkitOnly;
}

const PAPER = '#EEF1E4';
const OLIVE = '#51602E';
const INK = '#2B2A26';
const STONE = '#57534E';
const LEAF = '#D5DCBC';

// lucide-react's link-2 and shield-check, drawn on a 24-unit grid like the app's icons.
const LINK_ICON = ['M9 17H7A5 5 0 0 1 7 7h2', 'M15 7h2a5 5 0 1 1 0 10h-2', 'M8 12h8'];
const SHIELD_ICON = ['M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10', 'm9 12 2 2 4-4'];

// Story-shaped (9:16): Instagram's link sticker exists only in Stories, and WhatsApp
// status is the same shape. Instagram draws its own header over roughly the top 250px
// and its reply bar over the bottom 250px, so everything that matters sits between them.
const L = {
  w: 1080, h: 1920, band: 400, markY: 252, mark: 96, word: 64,
  nameY: 590, name: 100, ctaY: 662, cta: 44,
  tileY: 730, qr: 600, quiet: 40, pillGap: 40, pillH: 84, pill: 38, trustY: 1620, trust: 30,
} as const;

/**
 * Composes the on-screen QR into a branded, story-shaped PNG.
 *
 * The QR is redrawn on a white tile rather than exported bare: a transparent code on
 * a dark background will not scan, and scanners need the quiet zone around it. No
 * logo goes inside the code, which keeps error-correction level M forgiving on a
 * scuffed print. The username is burned in so a card found on a noticeboard still
 * says whose it is, and the link is spelled out for anyone looking at it on their
 * own phone, who cannot scan the screen they are reading it on.
 */
export async function qrCardPng(
  svg: SVGSVGElement,
  username: string,
  profileUrl: string
): Promise<string> {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const image = await loadImage(
    `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(clone))}`
  );

  // The site's own faces. Canvas draws with whatever is loaded at that moment, so
  // load them first; if that fails the fallbacks in each stack take over.
  const serif = '"Playfair Display", Georgia, "Times New Roman", serif';
  const sans = getComputedStyle(document.body).fontFamily || 'system-ui, sans-serif';
  await Promise.all(
    [`700 ${L.name}px ${serif}`, `400 ${L.cta}px ${sans}`, `600 ${L.pill}px ${sans}`, `500 ${L.trust}px ${sans}`].map(
      (font) => document.fonts.load(font).catch(() => [])
    )
  );

  const canvas = document.createElement('canvas');
  canvas.width = L.w;
  canvas.height = L.h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is unavailable');
  const mid = L.w / 2;

  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, L.w, L.h);

  // Olive band with the mark and wordmark, as in the site header.
  ctx.fillStyle = OLIVE;
  ctx.fillRect(0, 0, L.w, L.band);
  ctx.font = `700 ${L.word}px ${serif}`;
  setLetterSpacing(ctx, `${Math.round(L.word / 9)}px`);
  const wordWidth = ctx.measureText('ANONIFY').width;
  const gap = L.mark / 3.5;
  const left = mid - (L.mark + gap + wordWidth) / 2;
  ctx.save();
  ctx.translate(left, L.markY);
  ctx.scale(L.mark / 32, L.mark / 32);
  ctx.fillStyle = PAPER;
  ctx.fill(new Path2D(MARK_FILL), 'evenodd');
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = 0.6;
  ctx.lineCap = 'round';
  ctx.stroke(new Path2D(MARK_HAIRLINES));
  ctx.restore();
  ctx.fillStyle = PAPER;
  ctx.textAlign = 'left';
  ctx.fillText('ANONIFY', left + L.mark + gap, L.markY + L.mark * 0.76);
  setLetterSpacing(ctx, '0px');

  // Whose card it is, then what to do with it.
  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  fitFont(ctx, `@${username}`, 700, L.name, serif, L.w - 160);
  ctx.fillText(`@${username}`, mid, L.nameY);
  ctx.fillStyle = STONE;
  ctx.font = `400 ${L.cta}px ${sans}`;
  ctx.fillText('Send me an anonymous note', mid, L.ctaY);

  // White tile with a quiet zone, so the code scans on any surface it is printed on.
  const tile = L.qr + L.quiet * 2;
  const tileX = mid - tile / 2;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = LEAF;
  ctx.lineWidth = 3;
  roundedRect(ctx, tileX, L.tileY, tile, tile, L.quiet * 0.85);
  ctx.drawImage(image, tileX + L.quiet, L.tileY + L.quiet, L.qr, L.qr);

  // The link in words, in a pill with the link icon.
  const link = profileUrl.replace(/^https?:\/\//, '');
  const iconSize = L.pill * 1.15;
  const pad = L.pillH * 0.42;
  fitFont(ctx, link, 600, L.pill, sans, L.w - 160 - iconSize - pad * 2);
  const pillW = pad + iconSize + pad * 0.5 + ctx.measureText(link).width + pad;
  const pillX = mid - pillW / 2;
  const pillY = L.tileY + tile + L.pillGap;
  ctx.fillStyle = '#FFFFFF';
  roundedRect(ctx, pillX, pillY, pillW, L.pillH, L.pillH / 2);
  drawIcon(ctx, LINK_ICON, pillX + pad, pillY + (L.pillH - iconSize) / 2, iconSize, OLIVE);
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(link, pillX + pad + iconSize + pad * 0.5, pillY + L.pillH / 2 + 1);

  // The promises the site already makes, to whoever scans it.
  const trust = 'Your name is never attached · Abuse is filtered before delivery';
  ctx.font = `500 ${L.trust}px ${sans}`;
  const shield = L.trust * 1.25;
  const trustLeft = mid - (shield + L.trust * 0.4 + ctx.measureText(trust).width) / 2;
  drawIcon(ctx, SHIELD_ICON, trustLeft, L.trustY - shield / 2, shield, OLIVE);
  ctx.fillStyle = OLIVE;
  ctx.fillText(trust, trustLeft + shield + L.trust * 0.4, L.trustY);

  return canvas.toDataURL('image/png');
}

/** Shrinks the font until the text fits, for long usernames. */
function fitFont(
  ctx: CanvasRenderingContext2D,
  text: string,
  weight: number,
  size: number,
  family: string,
  maxWidth: number
) {
  ctx.font = `${weight} ${size}px ${family}`;
  while (size > 12 && ctx.measureText(text).width > maxWidth) {
    ctx.font = `${weight} ${(size -= 2)}px ${family}`;
  }
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  // roundRect is missing from browsers before 2023; a square corner beats no card.
  if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
  ctx.fill();
  ctx.stroke();
}

function drawIcon(
  ctx: CanvasRenderingContext2D,
  paths: string[],
  x: number,
  y: number,
  size: number,
  color: string
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  paths.forEach((d) => ctx.stroke(new Path2D(d)));
  ctx.restore();
}

/** Canvas letter-spacing is newer than the rest of the API; without it, plain text. */
function setLetterSpacing(ctx: CanvasRenderingContext2D, value: string) {
  if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = value;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Could not rasterise the QR code'));
    image.src = src;
  });
}

export function triggerDownload(dataUrl: string, filename: string) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  link.click();
}
