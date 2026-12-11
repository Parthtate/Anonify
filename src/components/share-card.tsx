'use client';

import { useEffect, useRef, useState } from 'react';
import QRCode from 'react-qr-code';
import { Check, Copy, Download, ExternalLink, Loader2, QrCode, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { cn } from '@/lib/utils';
import { WhatsAppIcon } from '@/components/brand-icons';
import {
  canNativeShare,
  nativeShare,
  qrCardPng,
  triggerDownload,
  whatsappShareUrl,
} from '@/lib/share';

type ShareCardProps = {
  username: string;
  profileUrl: string;
  copied: boolean;
  onCopy: () => void;
};

const SHARE_TEXT = 'Send me an anonymous note:';

export function ShareCard({ username, profileUrl, copied, onCopy }: ShareCardProps) {
  const { toast } = useToast();
  const qrRef = useRef<HTMLDivElement>(null);
  const [showShare, setShowShare] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);

  // Resolved after mount: navigator.share does not exist during the server render,
  // and branching on it directly would desynchronise the first paint.
  const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare(canNativeShare()), []);

  const handleNativeShare = async () => {
    const ok = await nativeShare({
      title: 'Anonify',
      text: `${SHARE_TEXT} `,
      url: profileUrl,
    });
    if (!ok) {
      toast({
        title: 'Could not open the share sheet',
        description: 'Copy the link instead.',
        variant: 'destructive',
      });
    }
  };

  const handleDownload = async () => {
    const svg = qrRef.current?.querySelector('svg');
    if (!svg) return;
    setIsDownloading(true);
    try {
      const png = await qrCardPng(svg as SVGSVGElement, username);
      triggerDownload(png, `anonify-${username}.png`);
      toast({
        title: 'Card saved',
        description: 'Print it, or post it and add your link on top.',
      });
    } catch {
      toast({
        title: 'Could not save the card',
        description: 'Your browser blocked the image export. Try the link instead.',
        variant: 'destructive',
      });
    } finally {
      setIsDownloading(false);
    }
  };

  const rowItemClass =
    'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-stone-800 transition-colors hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-olive';

  return (
    <div className="min-w-0 flex-1">
      <h2 id="share-heading" className="text-base font-semibold text-stone-900">
        Your link
      </h2>
      <p className="mt-1 text-sm text-stone-600">
        Anyone with this link can write to you without signing in.
      </p>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <input
          readOnly
          value={profileUrl}
          aria-label="Your public link"
          onFocus={(e) => e.currentTarget.select()}
          className="h-10 min-w-0 flex-1 rounded-md border border-leaf bg-stone-50 px-3 font-mono text-sm text-stone-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-olive"
        />
        <div className="flex gap-2">
          <Button
            onClick={onCopy}
            disabled={!profileUrl}
            className="min-w-[7.5rem] bg-clay text-white hover:bg-clay-dark"
          >
            {copied ? (
              <Check className="mr-2 h-4 w-4" aria-hidden="true" />
            ) : (
              <Copy className="mr-2 h-4 w-4" aria-hidden="true" />
            )}
            {copied ? 'Copied' : 'Copy link'}
          </Button>

          {/* One control instead of a row of them. Everything else lives in the
              panel below, so the card stays quiet until someone wants to share. */}
          <Button
            variant="outline"
            onClick={() => setShowShare((open) => !open)}
            disabled={!profileUrl}
            aria-expanded={showShare}
            aria-controls="share-panel"
            className="border-leaf bg-white text-stone-700 hover:bg-stone-100 hover:text-stone-900"
          >
            <Share2 className="mr-2 h-4 w-4" aria-hidden="true" />
            Share
          </Button>

          <Button
            asChild
            variant="outline"
            className={cn(
              'border-leaf bg-white text-stone-700 hover:bg-stone-100 hover:text-stone-900',
              !profileUrl && 'pointer-events-none opacity-50'
            )}
          >
            <a href={profileUrl || '#'} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="mr-2 h-4 w-4" aria-hidden="true" />
              Preview
            </a>
          </Button>
        </div>
      </div>

      <div
        id="share-panel"
        hidden={!showShare}
        className="mt-3 rounded-lg border border-leaf bg-stone-50 p-2"
      >
        {/* WhatsApp first: the most used app in India by a wide margin, and the only
            major platform that genuinely supports sharing from a web page. */}
        <a
          href={profileUrl ? whatsappShareUrl(profileUrl, SHARE_TEXT) : '#'}
          target="_blank"
          rel="noopener noreferrer"
          className={rowItemClass}
        >
          <span
            aria-hidden="true"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#25D366] text-white"
          >
            <WhatsAppIcon className="h-4 w-4" />
          </span>
          Share on WhatsApp
        </a>

        {/* Only where an OS share sheet exists. On desktop the rows above and below
            are the whole story. */}
        {canShare && (
          <button type="button" onClick={handleNativeShare} className={rowItemClass}>
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-stone-200">
              <Share2 className="h-3.5 w-3.5 text-stone-700" aria-hidden="true" />
            </span>
            More apps…
          </button>
        )}

        <button
          type="button"
          onClick={() => setShowQr((open) => !open)}
          aria-expanded={showQr}
          aria-controls="qr-panel"
          className={rowItemClass}
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-stone-200">
            <QrCode className="h-3.5 w-3.5 text-stone-700" aria-hidden="true" />
          </span>
          {showQr ? 'Hide QR code' : 'QR code'}
        </button>

        {/* Kept mounted once opened so the SVG stays available to the download. */}
        <div id="qr-panel" hidden={!showQr} className="mt-2 rounded-lg bg-white p-4">
          <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
            <div ref={qrRef} className="rounded-md bg-white p-3" aria-hidden="true">
              {profileUrl && (
                // level="M" survives a scuff or a fold on a printed card; "L" does not.
                <QRCode
                  value={profileUrl}
                  size={132}
                  level="M"
                  fgColor="#2B2A26"
                  bgColor="#FFFFFF"
                />
              )}
            </div>
            <div className="min-w-0 flex-1 text-center sm:text-left">
              <p className="text-sm font-semibold text-stone-900">
                Best for printing, or a screen someone else photographs
              </p>
              <p className="mt-1 text-xs leading-relaxed text-stone-600">
                On the same phone as your friend, the link is quicker. A QR earns its place on
                a table card, a poster, or a slide at an event.
              </p>
              <Button
                size="sm"
                onClick={handleDownload}
                disabled={!profileUrl || isDownloading}
                className="mt-3 bg-clay text-white hover:bg-clay-dark"
              >
                {isDownloading ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="mr-2 h-4 w-4" aria-hidden="true" />
                )}
                Download card
              </Button>
              <p className="mt-2 text-xs text-stone-500">
                A square PNG with your name on it — post it to Instagram and add your link
                with Instagram&apos;s link sticker.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
