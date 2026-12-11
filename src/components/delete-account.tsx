'use client';

import { useState } from 'react';
import axios, { AxiosError } from 'axios';
import { signOut } from 'next-auth/react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button, buttonVariants } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { PasswordInput } from '@/components/ui/password-input';
import { ApiResponse } from '@/types/ApiResponse';

export function DeleteAccount({ username }: { username?: string }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [open, setOpen] = useState(false);

  const handleDelete = async () => {
    setError(null);
    setIsDeleting(true);

    // Only a failure of this call means the account still exists. Everything after
    // it runs against an account that is already gone, so nothing below may report
    // a deletion failure — that is what previously left people on the dashboard
    // being told the delete had failed when it had in fact succeeded.
    try {
      await axios.post<ApiResponse>('/api/delete-account', { password });
    } catch (err) {
      const axiosError = err as AxiosError<ApiResponse>;
      // 404 means it was already deleted — a retry after a lost response, or a
      // second tab that got there first. That is the outcome being asked for, so
      // it falls through to the sign-out rather than showing a failure.
      if (axiosError.response?.status !== 404) {
        setError(
          axiosError.response?.data.message ?? 'Could not delete the account. Please try again.'
        );
        setIsDeleting(false);
        return;
      }
    }

    // The route has already expired the session cookie, so this is belt and braces:
    // it clears next-auth's client-side cache so no stale session is broadcast to
    // other tabs. redirect:false because the navigation below has to happen either
    // way, and a failed sign-out must not strand anyone on a dead dashboard.
    try {
      await signOut({ redirect: false });
    } catch {
      // Ignored on purpose: the account is gone and the cookie with it.
    }

    // replace, not assign: Back must not return to a dashboard for an account that
    // no longer exists.
    window.location.replace('/');
  };

  const reset = (next: boolean) => {
    setOpen(next);
    if (!next) {
      setPassword('');
      setError(null);
    }
  };

  return (
    <section
      aria-labelledby="danger-heading"
      className="mt-10 rounded-xl border border-red-200 bg-red-50/50 p-5 md:p-6"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h2 id="danger-heading" className="text-base font-semibold text-stone-900">
            Delete your account
          </h2>
          <p className="mt-1 max-w-prose text-sm leading-relaxed text-stone-600">
            Your account and every note in it are removed from the database straight away.
            Nothing is archived, and this cannot be undone.
          </p>

          <AlertDialog open={open} onOpenChange={reset}>
            <AlertDialogTrigger asChild>
              <Button
                variant="outline"
                className="mt-4 border-red-300 bg-white text-red-700 hover:bg-red-100 hover:text-red-800"
              >
                Delete account
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  Delete {username ? `@${username}` : 'your account'} permanently?
                </AlertDialogTitle>
                <AlertDialogDescription asChild>
                  <div className="space-y-2 text-sm">
                    <p>This removes, immediately and for good:</p>
                    <ul className="list-disc space-y-1 pl-5">
                      <li>Your account, email address and password</li>
                      <li>Every note in your inbox</li>
                      <li>Your link, so it stops working for anyone who still has it</li>
                    </ul>
                    <p>
                      {username ? `@${username}` : 'Your username'} becomes available again, so
                      somebody else could claim it later. Notes sent to your old link would
                      then reach them, not you.
                    </p>
                    <p>
                      Notes you already reported stay in the filter&apos;s training data. They
                      carry nothing that identifies you or the sender.
                    </p>
                  </div>
                </AlertDialogDescription>
              </AlertDialogHeader>

              <div className="space-y-2">
                <Label htmlFor="delete-password" className="text-sm font-medium text-stone-900">
                  Enter your password to confirm
                </Label>
                <PasswordInput
                  id="delete-password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="border-leaf focus-visible:ring-olive"
                />
                {error && (
                  <p role="alert" className="text-sm text-red-700">
                    {error}
                  </p>
                )}
              </div>

              <AlertDialogFooter>
                <AlertDialogCancel disabled={isDeleting}>Keep my account</AlertDialogCancel>
                {/* Not AlertDialogAction: that closes the dialog on click, which would
                    hide a wrong-password error and lose the typed password. */}
                <Button
                  onClick={handleDelete}
                  disabled={isDeleting || password.length === 0}
                  className={buttonVariants({ variant: 'destructive' })}
                >
                  {isDeleting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                      Deleting…
                    </>
                  ) : (
                    'Delete for good'
                  )}
                </Button>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>
    </section>
  );
}
