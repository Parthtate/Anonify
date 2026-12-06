/**
 * Sharing mechanics for a user's inbox link.
 *
 * What is deliberately absent: per-platform buttons for Instagram and Snapchat.
 * Posting to an Instagram Story needs Android implicit intents or iOS custom URL
 * schemes through Instagram's native SDK, which a web app cannot reach — that is
 * why NGL ships an app. The honest Instagram path is the downloadable card below,
 * which the user posts and then covers with Instagram's own link sticker.
 */

/** WhatsApp's documented share endpoint. Works from mobile and desktop web. */
export function whatsappShareUrl(url: string, text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`;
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

const CARD = 1080; // Square: prints cleanly, and fits a WhatsApp or Instagram post.
const PAPER = '#EEF1E4';
const OLIVE = '#51602E';
const INK = '#2B2A26';

/**
 * Composes the on-screen QR into a branded square PNG.
 *
 * The QR is redrawn on a white tile rather than exported bare: a transparent code on
 * a dark background will not scan, and scanners need the quiet zone around it. The
 * username is burned in so a card found on a noticeboard still says whose it is.
 */
export async function qrCardPng(svg: SVGSVGElement, username: string): Promise<string> {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');

  const qrPx = 620;
  const image = await loadImage(
    `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(clone))}`
  );

  const canvas = document.createElement('canvas');
  canvas.width = CARD;
  canvas.height = CARD;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is unavailable');

  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, CARD, CARD);

  // White tile with a quiet zone, so the code scans on any surface it is printed on.
  const quiet = 36;
  const tile = qrPx + quiet * 2;
  const tileX = (CARD - tile) / 2;
  const tileY = 150;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(tileX, tileY, tile, tile);
  ctx.drawImage(image, tileX + quiet, tileY + quiet, qrPx, qrPx);

  ctx.textAlign = 'center';

  ctx.fillStyle = OLIVE;
  ctx.font = '600 44px Georgia, "Times New Roman", serif';
  ctx.fillText('ANONIFY', CARD / 2, 92);

  ctx.fillStyle = INK;
  ctx.font = 'bold 64px Georgia, "Times New Roman", serif';
  ctx.fillText(`@${username}`, CARD / 2, tileY + tile + 96);

  ctx.fillStyle = OLIVE;
  ctx.font = '32px -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  ctx.fillText('Write to me anonymously · anonify.in', CARD / 2, tileY + tile + 152);

  return canvas.toDataURL('image/png');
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
