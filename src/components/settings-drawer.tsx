'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import axios, { AxiosError } from 'axios';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Check, Copy, KeyRound, Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { PasswordInput } from '@/components/ui/password-input';
import { useToast } from '@/components/ui/use-toast';
import { DeleteAccount } from '@/components/delete-account';
import { changePasswordSchema } from '@/schemas/resetPasswordSchema';
import { ApiResponse } from '@/types/ApiResponse';

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  username?: string;
  email?: string | null;
  profileUrl: string;
  /** The dashboard's copy action and its 2-second "copied" flag, shared with the share card. */
  copied: boolean;
  onCopy: () => void;
}

function ChangePasswordForm() {
  const { toast } = useToast();
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<z.infer<typeof changePasswordSchema>>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', password: '', confirmPassword: '' },
  });
  const { isSubmitting } = form.formState;

  const onSubmit = async (data: z.infer<typeof changePasswordSchema>) => {
    setFormError(null);
    try {
      const response = await axios.post<ApiResponse>('/api/change-password', data);
      toast({ title: 'Password changed', description: response.data.message });
      form.reset();
    } catch (error) {
      const axiosError = error as AxiosError<ApiResponse>;
      setFormError(
        axiosError.response?.data.message ?? 'Could not change the password. Please try again.'
      );
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="mt-3 space-y-3">
        <FormField
          name="currentPassword"
          control={form.control}
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-stone-900">Current password</FormLabel>
              <FormControl>
                <PasswordInput
                  autoComplete="current-password"
                  className="border-leaf focus-visible:ring-olive"
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          name="password"
          control={form.control}
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-stone-900">New password</FormLabel>
              <FormControl>
                <PasswordInput
                  autoComplete="new-password"
                  className="border-leaf focus-visible:ring-olive"
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          name="confirmPassword"
          control={form.control}
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-stone-900">Repeat new password</FormLabel>
              <FormControl>
                <PasswordInput
                  autoComplete="new-password"
                  className="border-leaf focus-visible:ring-olive"
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        {formError && (
          <p role="alert" className="text-sm text-red-700">
            {formError}
          </p>
        )}
        <Button
          type="submit"
          disabled={isSubmitting}
          className="w-full bg-clay text-white hover:bg-clay-dark"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
              Saving…
            </>
          ) : (
            'Change password'
          )}
        </Button>
      </form>
    </Form>
  );
}

export function SettingsDrawer({
  open,
  onClose,
  username,
  email,
  profileUrl,
  copied,
  onCopy,
}: SettingsDrawerProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const [showPasswordForm, setShowPasswordForm] = useState(false);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    // The page behind must not scroll while the drawer is the thing in focus.
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-stone-900/40" onClick={onClose} aria-hidden="true" />
      {/* shortcut: no focus trap — Tab can leave the drawer for the page behind;
          add one if an accessibility review calls for it. */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-heading"
        className="absolute inset-y-0 right-0 flex w-full max-w-sm flex-col overflow-y-auto bg-white shadow-xl animate-in slide-in-from-right duration-200 motion-reduce:animate-none"
      >
        <header className="flex items-center justify-between border-b border-leaf px-5 py-4">
          <h2 id="settings-heading" className="font-display text-xl font-bold text-stone-900">
            Settings
          </h2>
          <Button
            ref={closeRef}
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Close settings"
            className="text-stone-600 hover:bg-stone-100 hover:text-stone-900"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </Button>
        </header>

        <div className="flex-1 px-5 pb-8">
          <section aria-labelledby="profile-heading" className="mt-5">
            <h3 id="profile-heading" className="text-sm font-semibold text-stone-900">
              Profile
            </h3>
            <dl className="mt-2 space-y-2 rounded-lg border border-leaf bg-stone-50 p-4 text-sm">
              <div>
                <dt className="text-xs text-stone-500">Username</dt>
                <dd className="font-medium text-stone-900">{username ? `@${username}` : '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-stone-500">Email</dt>
                <dd className="break-all font-medium text-stone-900">{email || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-stone-500">Your link</dt>
                <dd className="flex items-start justify-between gap-2">
                  <span className="min-w-0 break-all font-medium text-stone-900">
                    {profileUrl || '—'}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={onCopy}
                    disabled={!profileUrl}
                    aria-label={copied ? 'Link copied' : 'Copy your link'}
                    title={copied ? 'Copied' : 'Copy link'}
                    className="-mr-2 -mt-2 shrink-0 text-stone-600 hover:bg-stone-100 hover:text-stone-900"
                  >
                    {copied ? (
                      <Check className="h-4 w-4 text-olive" aria-hidden="true" />
                    ) : (
                      <Copy className="h-4 w-4" aria-hidden="true" />
                    )}
                  </Button>
                </dd>
              </div>
            </dl>
          </section>

          <section aria-labelledby="password-heading" className="mt-6">
            <h3 id="password-heading" className="text-sm font-semibold text-stone-900">
              Password
            </h3>
            <div className="mt-2 rounded-lg border border-leaf bg-stone-50 p-4">
              {showPasswordForm ? (
                <>
                  <ChangePasswordForm />
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowPasswordForm(false)}
                    className="mt-2 w-full text-stone-600 hover:bg-stone-100 hover:text-stone-900"
                  >
                    Cancel
                  </Button>
                </>
              ) : (
                <Button
                  variant="outline"
                  onClick={() => setShowPasswordForm(true)}
                  className="w-full border-leaf bg-white text-stone-700 hover:bg-stone-100 hover:text-stone-900"
                >
                  <KeyRound className="mr-2 h-4 w-4" aria-hidden="true" />
                  Change password
                </Button>
              )}
            </div>
          </section>

          <DeleteAccount username={username} />

          <nav
            aria-label="Legal"
            className="mt-8 flex justify-center gap-3 text-xs text-stone-500"
          >
            <Link href="/terms" className="underline-offset-2 hover:text-stone-700 hover:underline">
              Terms &amp; Conditions
            </Link>
            <span aria-hidden="true">·</span>
            <Link
              href="/privacy"
              className="underline-offset-2 hover:text-stone-700 hover:underline"
            >
              Privacy Policy
            </Link>
          </nav>
        </div>
      </aside>
    </div>
  );
}
