'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { Loader2, ShieldCheck, ShieldX } from 'lucide-react';
import type { Verdict } from '@/lib/moderate.ts';
import { cn } from '@/lib/utils';

/**
 * Plays each child's motion (globals.css) as that child itself scrolls into view: its
 * direct children, and the children of a [data-stagger] list. Triggering the whole block
 * at once finished the motion before its lower cards were on screen. A child already on
 * screen at load is left alone, so nothing visible blinks out, and without script
 * nothing is hidden.
 */
export function Reveal({ className, children }: { className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        // Children arriving together (a row of cards) follow one another.
        entries
          .filter((entry) => entry.isIntersecting)
          .forEach(({ target }, i) => {
            const item = target as HTMLElement;
            item.style.setProperty('--step', `${i * 140}ms`);
            item.dataset.inview = 'true';
            observer.unobserve(item);
          });
      },
      // Far enough in to be seen; fixed, so on a very tall screen the last items still get there.
      { rootMargin: '0px 0px -120px 0px' }
    );
    ref.current
      ?.querySelectorAll<HTMLElement>(
        ':scope > :not([data-stagger]), :scope > [data-stagger] > *'
      )
      .forEach((item) => {
        if (item.getBoundingClientRect().top < window.innerHeight) return;
        item.dataset.inview = 'false';
        observer.observe(item);
      });
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}

/** Native <details> can't animate open — closed content isn't rendered — so this is a
 *  minimal accordion using the 0fr→1fr grid trick, which transitions in every modern browser. */
export function FaqList({ items }: { items: { q: string; a: string }[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  return (
    <ul className="divide-y divide-leaf border-y border-leaf">
      {items.map((item, i) => {
        const open = openIndex === i;
        return (
          <li key={item.q}>
            <h3>
              <button
                type="button"
                id={`faq-btn-${i}`}
                aria-expanded={open}
                aria-controls={`faq-panel-${i}`}
                onClick={() => setOpenIndex(open ? null : i)}
                className="flex w-full items-start justify-between gap-4 py-4 text-left font-semibold text-stone-900 transition-colors hover:text-olive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-olive motion-reduce:transition-none"
              >
                {item.q}
                <span
                  aria-hidden="true"
                  className={cn(
                    'mt-0.5 shrink-0 text-xl leading-none text-olive transition-transform duration-300 ease-out motion-reduce:transition-none',
                    open && 'rotate-45'
                  )}
                >
                  +
                </span>
              </button>
            </h3>
            <div
              id={`faq-panel-${i}`}
              role="region"
              aria-labelledby={`faq-btn-${i}`}
              className={cn(
                'grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none',
                open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
              )}
            >
              <div className="overflow-hidden" aria-hidden={!open}>
                <p
                  className={cn(
                    'pb-5 pr-8 text-sm leading-relaxed text-stone-600 transition-opacity duration-300 motion-reduce:transition-none',
                    open ? 'opacity-100' : 'opacity-0'
                  )}
                >
                  {item.a}
                </p>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

type Sample = { label: string; text: string; verdict: Verdict };

const SAMPLE_MS = 3000;

export function FilterDemo({ samples }: { samples: Sample[] }) {
  const [text, setText] = useState(samples[0].text);
  const [verdict, setVerdict] = useState<Verdict | null>(samples[0].verdict);
  // The samples play in a loop until the visitor takes over; carrying on after that
  // would overwrite what they are writing.
  const [playing, setPlaying] = useState(true);
  const [isScoring, setIsScoring] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const verdictRef = useRef<HTMLDivElement>(null);

  // Animated from here rather than by remounting on a key, which would drop the caret.
  const show = useCallback((sample: Sample) => {
    setText(sample.text);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const easing = 'cubic-bezier(0.33, 0.6, 0.35, 1)';
    inputRef.current?.animate([{ opacity: 0, translate: '64px 0' }, {}], {
      duration: 600,
      easing,
    });
    // The verdict follows the note it judges.
    verdictRef.current?.animate([{ opacity: 0, translate: '0 16px' }, {}], {
      duration: 450,
      delay: 350,
      easing,
      fill: 'backwards',
    });
  }, []);

  // Put the caret in the demo on arrival so it visibly invites editing. Restricted to
  // large screens with a real pointer: on touch this would open the keyboard and scroll
  // the hero out of view, and preventScroll stops the page jumping even on desktop.
  useEffect(() => {
    const safeToFocus = window.matchMedia(
      '(min-width: 1024px) and (hover: hover) and (pointer: fine)'
    ).matches;
    if (!safeToFocus) return;
    const el = inputRef.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);

  useEffect(() => {
    if (!playing || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setTimeout(() => {
      const current = samples.findIndex((sample) => sample.text === text);
      show(samples[(current + 1) % samples.length]);
    }, SAMPLE_MS);
    return () => clearTimeout(timer);
  }, [playing, text, samples, show]);

  useEffect(() => {
    const scored = samples.find((sample) => sample.text === text);
    if (scored) {
      setVerdict(scored.verdict);
      return;
    }
    const sample = text.trim();
    if (!sample) {
      setVerdict(null);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsScoring(true);
      try {
        const { data } = await axios.post<Verdict>(
          '/api/moderation-demo',
          { text: sample },
          { signal: controller.signal }
        );
        setVerdict(data);
      } catch {
        // An aborted or failed probe simply leaves the previous verdict in place.
      } finally {
        setIsScoring(false);
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [text, samples]);

  return (
    <div className="rounded-2xl border border-leaf bg-white p-5 shadow-sm md:p-6">
      <div className="flex flex-wrap gap-2">
        {samples.map((sample) => (
          <button
            key={sample.label}
            type="button"
            onClick={() => {
              setPlaying(false);
              show(sample);
            }}
            className={cn(
              'rounded-full border px-3 py-1.5 text-xs font-medium transition-[color,background-color,border-color,transform] duration-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-olive motion-reduce:transition-none motion-reduce:active:scale-100',
              text === sample.text
                ? 'border-olive bg-olive text-white'
                : 'border-leaf bg-stone-50 text-stone-700 hover:border-sage hover:bg-stone-100'
            )}
          >
            {sample.label}
          </button>
        ))}
      </div>

      <label htmlFor="demo" className="mt-4 block text-sm font-semibold text-stone-900">
        Write a note
      </label>
      {/* The box is the wrapper, so a new note slides inside it while the frame stays put. */}
      <div className="mt-2 overflow-hidden rounded-lg border border-leaf bg-stone-50 focus-within:ring-2 focus-within:ring-olive">
        <textarea
          id="demo"
          ref={inputRef}
          value={text}
          onPointerDown={() => setPlaying(false)}
          onKeyDown={() => setPlaying(false)}
          onChange={(e) => {
            setPlaying(false);
            setText(e.target.value);
          }}
          rows={3}
          maxLength={300}
          className="block w-full resize-none bg-transparent p-3 font-display text-lg leading-relaxed text-stone-800 focus:outline-none"
        />
      </div>

      {/* Silent while the samples loop: a screen reader would announce one every 3s.
          Two lines tall on phones, where one verdict wraps and would shift the page. */}
      <div
        ref={verdictRef}
        className="mt-4 flex min-h-10 items-center justify-between gap-4 sm:min-h-0"
        aria-live={playing ? 'off' : 'polite'}
      >
        {verdict ? (
          <>
            <p
              className={cn(
                'flex items-center gap-2 text-sm font-semibold',
                verdict.blocked ? 'text-red-700' : 'text-olive'
              )}
            >
              {verdict.blocked ? (
                <ShieldX className="h-5 w-5" aria-hidden="true" />
              ) : (
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              )}
              {verdict.blocked ? 'Blocked before delivery' : 'Delivered'}
            </p>
            <p className="flex items-center gap-2 text-xs text-stone-500">
              {isScoring && <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />}
              {verdict.reason === 'term' ? (
                'matched a blocked term'
              ) : (
                <>
                  <span className="tabular-nums">{verdict.score}%</span> likely offensive
                </>
              )}
            </p>
          </>
        ) : (
          <p className="text-sm text-stone-500">Type something to see the verdict.</p>
        )}
      </div>

      <div
        className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-stone-100"
        role="img"
        aria-label={
          verdict
            ? verdict.reason === 'term'
              ? 'Blocked by the term list'
              : `${verdict.score} percent likely offensive`
            : 'No score yet'
        }
      >
        <div
          className={cn(
            'h-full rounded-full transition-all duration-700 motion-reduce:transition-none',
            verdict?.blocked ? 'bg-red-500' : 'bg-sage'
          )}
          style={{ width: `${verdict?.reason === 'term' ? 100 : (verdict?.score ?? 0)}%` }}
        />
      </div>
    </div>
  );
}
