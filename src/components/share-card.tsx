'use client';

import { useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import QRCode from 'react-qr-code';
import { Check, Copy, Download, ExternalLink, Loader2, QrCode, Share2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { cn } from '@/lib/utils';
import { WhatsAppIcon } from '@/components/brand-icons';
import {
  canNativeShare,
  canShareFiles,
  nativeShare,
  qrCardPng,
  sharesFileWithText,
  triggerDownload,
  whatsappShareUrl,
} from '@/lib/share';

type ShareCardProps = {
  username: string;
  profileUrl: string;
  copied: boolean;
  onCopy: () => void;
};

const SHARE_TEXT = '🤫 Send me an anonymous note. No sign-in, and your name is never attached 👇';

export function ShareCard({ username, profileUrl, copied, onCopy }: ShareCardProps) {
  const { toast } = useToast();
  const qrRef = useRef<HTMLDivElement>(null);
  const [showQr, setShowQr] = useState(false);
  const [downloading, setDownloading] = useState(false);

  // Resolved after mount: navigator.share does not exist during the server render,
  // and branching on it directly would desynchronise the first paint.
  const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare(canNativeShare()), []);
  const [canShareCard, setCanShareCard] = useState(false);
  useEffect(() => setCanShareCard(canShareFiles()), []);

  // Rendered as soon as the QR opens, not on tap: the share sheet only opens while the
  // tap still counts as a user gesture, and Safari's window is shorter than a render.
  const [cardFile, setCardFile] = useState<File | null>(null);
  useEffect(() => {
    if (!showQr || !canShareCard || cardFile) return;
    const svg = qrRef.current?.querySelector('svg');
    if (!svg) return;
    let live = true;
    qrCardPng(svg as SVGSVGElement, username, profileUrl)
      .then((png) => fetch(png))
      .then((response) => response.blob())
      .then((blob) => {
        if (live) setCardFile(new File([blob], `anonify-${username}.png`, { type: 'image/png' }));
      })
      // No image to share, so no button promising one; Download can still be tried.
      .catch(() => setCanShareCard(false));
    return () => {
      live = false;
    };
  }, [showQr, canShareCard, cardFile, username, profileUrl]);

  const handleShareCard = async () => {
    if (!cardFile) return;
    const withCaption = sharesFileWithText(navigator.userAgent);
    if (!withCaption) {
      // Called before the share, while the tap is still a user gesture.
      navigator.clipboard
        ?.writeText(profileUrl)
        .then(() =>
          toast({
            title: 'Link copied',
            description: 'Paste it as the caption so people can tap through.',
          })
        )
        .catch(() => {});
    }
    try {
      await navigator.share(
        withCaption
          ? { files: [cardFile], text: `${SHARE_TEXT}\n${profileUrl}` }
          : { files: [cardFile] }
      );
    } catch (error) {
      if ((error as Error)?.name === 'AbortError') return;
      toast({
        title: 'Could not open the share sheet',
        description: 'Download the card and post it instead.',
        variant: 'destructive',
      });
    }
  };

  const handleNativeShare = async () => {
    const ok = await nativeShare({
      title: 'Anonify',
      text: `${SHARE_TEXT}\n`,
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
    setDownloading(true);
    try {
      const png = await qrCardPng(svg as SVGSVGElement, username, profileUrl);
      triggerDownload(png, `anonify-${username}.png`);
      toast({
        title: 'Card saved',
        description: 'Post it to your story, then add your link with the link sticker.',
      });
    } catch {
      toast({
        title: 'Could not save the card',
        description: 'Your browser blocked the image export. Try the link instead.',
        variant: 'destructive',
      });
    } finally {
      setDownloading(false);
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
        {/* Copy lives inside the field it copies. Three labelled buttons in one row
            overflowed the card on a phone and cut Preview off. */}
        <div className="relative min-w-0 flex-1">
          <input
            readOnly
            value={profileUrl}
            aria-label="Your public link"
            onFocus={(e) => e.currentTarget.select()}
            className="h-10 w-full rounded-md border border-leaf bg-stone-50 pl-3 pr-11 font-mono text-base text-stone-800 md:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-olive"
          />
          <button
            type="button"
            onClick={onCopy}
            disabled={!profileUrl}
            aria-label={copied ? 'Link copied' : 'Copy link'}
            title={copied ? 'Copied' : 'Copy link'}
            className="absolute inset-y-0 right-0 grid w-10 place-items-center rounded-r-md text-stone-600 transition-colors hover:bg-stone-100 hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-olive disabled:pointer-events-none disabled:opacity-50"
          >
            {copied ? (
              <Check className="h-4 w-4 text-olive" aria-hidden="true" />
            ) : (
              <Copy className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
          {/* The icon swap is silent to a screen reader; this says it out loud. */}
          <span role="status" className="sr-only">
            {copied ? 'Link copied' : ''}
          </span>
        </div>
        <div className="flex gap-2">
          {/* One control instead of a row of them. Everything else opens in a
              dialog, so the card never grows under the inbox. */}
          <Dialog.Root>
            <Dialog.Trigger asChild>
              <Button
                variant="outline"
                disabled={!profileUrl}
                className="flex-1 border-leaf bg-white text-stone-700 hover:bg-stone-100 hover:text-stone-900 sm:flex-none"
              >
                <Share2 className="mr-2 h-4 w-4" aria-hidden="true" />
                Share
              </Button>
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-50 bg-stone-900/40 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0 motion-reduce:animate-none" />
              {/* The slide-1/2 classes hold the centring: the animation replaces `transform`. */}
              <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl border border-leaf bg-white p-5 shadow-xl data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0 data-[state=open]:zoom-in-95 data-[state=closed]:zoom-out-95 data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-1/2 data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-1/2 motion-reduce:animate-none">
                <Dialog.Title className="pr-10 font-display text-xl font-bold text-stone-900">
                  Share your link
                </Dialog.Title>
                <Dialog.Description className="mt-1 break-all pr-10 font-mono text-xs text-stone-500">
                  {profileUrl}
                </Dialog.Description>
                <div className="mt-4 space-y-1">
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
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-leaf">
                        <Share2 className="h-3.5 w-3.5 text-olive" aria-hidden="true" />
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
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-leaf">
                      <QrCode className="h-3.5 w-3.5 text-olive" aria-hidden="true" />
                    </span>
                    {showQr ? 'Hide QR code' : 'QR code'}
                  </button>

                  {/* Hidden, not unmounted, while the dialog is open: the download reads this SVG. */}
                  <div
                    id="qr-panel"
                    hidden={!showQr}
                    className="mt-2 rounded-lg border border-leaf bg-stone-50 p-4"
                  >
                    <div className="flex flex-col items-center gap-4">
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
                      <div className="text-center">
                        <p className="text-sm font-semibold text-stone-900">
                          Scan it here, or post it as a story
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-stone-600">
                          Someone next to you can scan this straight off your screen. The card is
                          sized for an Instagram story or WhatsApp status, with your link written
                          on it for anyone viewing it on their own phone.
                        </p>
                        <div className="mt-3 flex flex-wrap justify-center gap-2">
                          <Button
                            size="sm"
                            onClick={handleDownload}
                            disabled={!profileUrl || downloading}
                            className="bg-clay text-white hover:bg-clay-dark"
                          >
                            {downloading ? (
                              <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                            ) : (
                              <Download className="mr-2 h-4 w-4" aria-hidden="true" />
                            )}
                            Download
                          </Button>
                          {/* Straight to WhatsApp status or a chat, where the phone allows it. */}
                          {canShareCard && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={handleShareCard}
                              disabled={!cardFile}
                              className="border-leaf bg-white text-stone-700 hover:bg-stone-100 hover:text-stone-900"
                            >
                              {cardFile ? (
                                <Share2 className="mr-2 h-4 w-4" aria-hidden="true" />
                              ) : (
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                              )}
                              Share card
                            </Button>
                          )}
                        </div>
                        <p className="mt-2 text-xs text-stone-500">
                          On Instagram, add your link with the link sticker so people can tap
                          through.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
                {/* Last in the DOM so focus opens on the first share option, not on Close. */}
                <Dialog.Close asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Close"
                    className="absolute right-3 top-3 text-stone-600 hover:bg-stone-100 hover:text-stone-900"
                  >
                    <X className="h-5 w-5" aria-hidden="true" />
                  </Button>
                </Dialog.Close>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>

          <Button
            asChild
            variant="outline"
            className={cn(
              'flex-1 border-leaf bg-white text-stone-700 hover:bg-stone-100 hover:text-stone-900 sm:flex-none',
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
    </div>
  );
}
