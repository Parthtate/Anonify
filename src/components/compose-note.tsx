'use client';

import { useState } from 'react';
import axios, { AxiosError } from 'axios';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { AlertCircle, Check, Loader2, RefreshCcw, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { messageSchema } from '@/schemas/messageSchema';
import { ApiResponse } from '@/types/ApiResponse';

const MIN_LENGTH = 10;
const MAX_LENGTH = 300;
const VISIBLE_PROMPTS = 3;

type SendError = { title: string; detail: string };

type ComposeNoteProps = {
  username: string;
  /** The recipient's role pool, already rotated for the day by the page. */
  prompts: readonly string[];
};

export function ComposeNote({ username, prompts }: ComposeNoteProps) {
  const form = useForm<z.infer<typeof messageSchema>>({
    resolver: zodResolver(messageSchema),
    defaultValues: { content: '' },
  });
  const content = form.watch('content') ?? '';
  const tooShort = content.trim().length < MIN_LENGTH;
  const ready = !tooShort && content.length > 0;

  const [sendError, setSendError] = useState<SendError | null>(null);
  const [isSending, setIsSending] = useState(false);
  // The form stays mounted after a send and says so in place. Swapping it for a
  // separate confirmation card changed the page height under the sender's thumb
  // and closed the phone keyboard mid-tap.
  const [sent, setSent] = useState(false);
  // The pool ships with the page, so there is no request to make and no loading
  // state to show. The window advances by three and wraps, so a visitor never sees
  // the same prompt twice until they have been through the whole list.
  const [start, setStart] = useState(0);
  const visible = Array.from(
    { length: Math.min(VISIBLE_PROMPTS, prompts.length) },
    (_, index) => prompts[(start + index) % prompts.length]
  );
  const shuffle = () => setStart((current) => (current + VISIBLE_PROMPTS) % prompts.length);

  const onSubmit = async (data: z.infer<typeof messageSchema>) => {
    setIsSending(true);
    setSendError(null);
    try {
      await axios.post<ApiResponse>('/api/send-message', { ...data, username });
      form.reset({ content: '' });
      setSent(true);
    } catch (error) {
      const axiosError = error as AxiosError<ApiResponse>;
      const code = axiosError.response?.status;
      const detail = axiosError.response?.data.message ?? 'Check your connection and try again.';
      const title =
        code === 400 && /inappropriate/i.test(detail)
          ? 'Blocked by the content filter'
          : code === 400
            ? 'Not sent'
            : code === 403
              ? `@${username} just paused their inbox`
              : code === 404
                ? 'No one is at this link'
                : 'Something went wrong';
      setSendError({ title, detail });
    } finally {
      setIsSending(false);
    }
  };

  const applySuggestion = (text: string) => {
    // Picking a prompt after a send starts the next note with it.
    setSent(false);
    form.setValue('content', text, { shouldValidate: true, shouldDirty: true });
    setSendError(null);
    form.setFocus('content');
  };

  return (
    // One column on every screen: the prompts sit in the same card as the note, so
    // there is no sidebar to line up and phones and desktops read in the same order.
    <section aria-labelledby="compose-heading" className="mx-auto max-w-2xl">
      <div className="flex items-center gap-4">
        {/* A wax-seal monogram: the letter comes from the username, so server and
            client always agree on it. */}
        <div
          aria-hidden="true"
          className="grid h-14 w-14 shrink-0 -rotate-6 place-items-center rounded-full bg-olive font-display text-2xl font-bold text-paper shadow-[0_3px_0_rgba(43,42,38,0.28)] ring-2 ring-sage/70 ring-offset-2 ring-offset-stone-50"
        >
          {username.charAt(0).toUpperCase()}
        </div>
        <div className="min-w-0">
          <h1
            id="compose-heading"
            className="break-words font-display text-3xl font-bold text-stone-900 md:text-4xl"
          >
            Write to @{username}
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            No sign-in needed, and your name is never attached.
          </p>
        </div>
      </div>

      <div className="mt-6 rounded-xl border border-leaf bg-white shadow-sm">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="p-5 md:p-6">
            <FormField
              control={form.control}
              name="content"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-sm font-semibold text-stone-900">
                    Your note
                  </FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      onChange={(event) => {
                        field.onChange(event);
                        setSent(false);
                      }}
                      rows={6}
                      maxLength={MAX_LENGTH}
                      // A successful send clears the box, so nothing typed meanwhile may be lost.
                      // Not disabled: that would close the phone keyboard.
                      readOnly={isSending}
                      placeholder={
                        prompts[0] ? `e.g. ${prompts[0]}` : 'Something honest, kind, or curious…'
                      }
                      className="min-h-[9.5rem] resize-y border-leaf bg-white px-4 py-3 font-display text-lg text-stone-800 md:text-lg placeholder:font-sans placeholder:text-base placeholder:text-stone-400 focus-visible:ring-olive"
                    />
                  </FormControl>
                  <div className="flex items-start justify-between gap-4 text-xs">
                    <FormMessage />
                    <span
                      className={cn(
                        'ml-auto inline-flex shrink-0 items-center gap-1 tabular-nums',
                        ready
                          ? 'font-medium text-olive'
                          : content.length > 0
                            ? 'text-clay-dark'
                            : 'text-stone-500'
                      )}
                    >
                      {ready && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                      {content.length} / {MAX_LENGTH}
                      {tooShort && content.length > 0 && ` · at least ${MIN_LENGTH}`}
                      {ready && ' · ready to send'}
                    </span>
                  </div>
                </FormItem>
              )}
            />
            <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
              {/* The confirmation takes the filter line's place beside Send. The slot is as
                  tall as either, so nothing moves under the sender's thumb. */}
              <div className="flex min-h-10 min-w-0 items-center">
                {!sent && (
                  <p className="inline-flex items-center gap-1.5 text-xs text-stone-500">
                    <ShieldCheck className="h-3.5 w-3.5 text-moss" aria-hidden="true" />
                    Notes are filtered for abuse before delivery.
                  </p>
                )}
                {/* Always mounted, so a screen reader announces the text when it appears. */}
                <div role="status" className="min-w-0">
                  {sent && (
                    <p className="flex items-center gap-2 rounded-lg border border-leaf bg-stone-50 px-3.5 py-2 text-sm font-semibold text-stone-900">
                      <Check className="h-4 w-4 shrink-0 text-olive" aria-hidden="true" />
                      <span className="min-w-0 break-words">Sent to @{username}.</span>
                    </p>
                  )}
                </div>
              </div>
              <Button
                type="submit"
                disabled={isSending || tooShort}
                className="min-w-[7rem] bg-clay text-white hover:bg-clay-dark"
              >
                {isSending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                    Sending…
                  </>
                ) : (
                  'Send'
                )}
              </Button>
            </div>

            {sendError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900"
              >
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="font-semibold">{sendError.title}</p>
                  <p className="mt-0.5">{sendError.detail}</p>
                </div>
              </div>
            )}
          </form>
        </Form>

        <section
          aria-labelledby="ideas-heading"
          className="rounded-b-xl border-t border-leaf bg-stone-50 p-5 md:p-6"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 id="ideas-heading" className="text-sm font-semibold text-stone-900">
              Steal one of these
            </h2>
            <Button
              variant="ghost"
              size="sm"
              onClick={shuffle}
              disabled={prompts.length <= VISIBLE_PROMPTS}
              className="-mr-2 text-stone-600 hover:bg-stone-100 hover:text-stone-900"
            >
              <RefreshCcw className="mr-2 h-4 w-4" aria-hidden="true" />
              Shuffle
            </Button>
          </div>
          <p className="text-xs text-stone-500">Tap one to use it as your note, then edit freely.</p>
          {/* Keyed on the window so a shuffle re-deals the prompts with one soft motion. */}
          <ul
            key={start}
            className="mt-3 grid gap-2.5 animate-in fade-in slide-in-from-bottom-1 duration-200 motion-reduce:animate-none sm:grid-cols-3"
          >
            {visible.map((text) => (
              <li key={text}>
                <button
                  type="button"
                  onClick={() => applySuggestion(text)}
                  disabled={isSending}
                  className="h-full w-full rounded-lg border border-leaf bg-white px-3.5 py-3 text-left font-display text-[0.95rem] leading-snug text-stone-800 transition-colors hover:border-sage hover:bg-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-olive motion-reduce:transition-none"
                >
                  {text}
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </section>
  );
}
