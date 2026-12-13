'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import axios, { AxiosError } from 'axios';
import { Loader2, RefreshCcw, Settings, ShieldCheck, Trash2 } from 'lucide-react';
import { signOut, useSession } from 'next-auth/react';
import { MessageCard } from '@/components/message-card';
import { ShareCard } from '@/components/share-card';
import { SettingsDrawer } from '@/components/settings-drawer';
import { DEFAULT_ROLE, ROLES, ROLE_HINTS, ROLE_LABELS, type Role } from '@/lib/prompts';
import {
  AlertDialog,
  AlertDialogAction,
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
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/use-toast';
import { cn } from '@/lib/utils';
import { Message } from '@/model/User';
import { ApiResponse } from '@/types/ApiResponse';

const BATCH_SIZE = 12;
const FALLBACK_ERROR = 'Check your connection and try again.';

export default function UserDashboard() {
  const { data: session } = useSession();
  const username = session?.user?.username;
  const { toast } = useToast();

  const [messages, setMessages] = useState<Message[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [isLoadingMessages, setIsLoadingMessages] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isDeletingAll, setIsDeletingAll] = useState(false);
  const [isAccepting, setIsAccepting] = useState<boolean | null>(null);
  const [isSavingAccept, setIsSavingAccept] = useState(false);
  const [role, setRole] = useState<Role | null>(null);
  // null while the settings request is in flight; false only for accounts that
  // predate the sign-up gate.
  const [ageConfirmed, setAgeConfirmed] = useState<boolean | null>(null);
  const [isConfirmingAge, setIsConfirmingAge] = useState(false);
  const [isSavingRole, setIsSavingRole] = useState(false);
  const [profileUrl, setProfileUrl] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (username) setProfileUrl(`${window.location.origin}/u/${username}`);
  }, [username]);

  /**
   * A 404 from a session-level endpoint means the account behind this session is
   * gone — deleted here, deleted from another device, or restored away. The JWT is
   * stateless so it cannot know that, and the middleware keeps treating the holder
   * as signed in, which is how a dead session ends up stuck on a failing dashboard.
   * Ending it from here is the only place that can tell.
   *
   * Applied to every call whose 404 can only mean the account itself is gone:
   * get-messages, accept-messages, confirm-age, role and delete-messages. Not to
   * delete-message or report-message, where a 404 means that one note is already
   * gone and the account is fine.
   */
  const endDeadSession = useCallback((error: unknown) => {
    if ((error as AxiosError)?.response?.status !== 404) return false;
    // If sign-out itself fails the cookie may survive, so leave anyway: staying on
    // a dashboard for an account that is gone is the one outcome to avoid.
    signOut({ redirect: false })
      .catch(() => undefined)
      .finally(() => window.location.replace('/'));
    return true;
  }, []);

  const showLoadError = useCallback(
    (error: unknown) => {
      if (endDeadSession(error)) return;
      const axiosError = error as AxiosError<ApiResponse>;
      toast({
        title: 'Could not load your notes',
        description: axiosError.response?.data.message ?? FALLBACK_ERROR,
        variant: 'destructive',
      });
    },
    [toast, endDeadSession]
  );

  // 'initial' shows skeletons; 'visible' dims the current list; 'silent' swaps in place.
  const fetchLatest = useCallback(
    async (mode: 'initial' | 'visible' | 'silent') => {
      if (mode === 'initial') setIsLoadingMessages(true);
      if (mode === 'visible') setIsRefreshing(true);
      try {
        const { data } = await axios.get<ApiResponse>('/api/get-messages', {
          params: { limit: BATCH_SIZE },
        });
        setMessages(data.messages ?? []);
        setTotal(data.total ?? 0);
        setHasMore(Boolean(data.hasMore));
      } catch (error) {
        showLoadError(error);
      } finally {
        setIsLoadingMessages(false);
        setIsRefreshing(false);
      }
    },
    [showLoadError]
  );

  const loadMore = async () => {
    const oldest = messages[messages.length - 1];
    if (!oldest || isLoadingMore) return;
    setIsLoadingMore(true);
    try {
      const { data } = await axios.get<ApiResponse>('/api/get-messages', {
        params: { before: new Date(oldest.createdAt).toISOString(), limit: BATCH_SIZE },
      });
      const incoming = data.messages ?? [];
      setMessages((current) => {
        const seen = new Set(current.map((m) => m._id));
        return [...current, ...incoming.filter((m) => !seen.has(m._id))];
      });
      setTotal(data.total ?? total);
      setHasMore(Boolean(data.hasMore));
    } catch (error) {
      showLoadError(error);
    } finally {
      setIsLoadingMore(false);
    }
  };

  const fetchAcceptMessages = useCallback(async () => {
    try {
      const { data } = await axios.get<ApiResponse>('/api/accept-messages');
      setIsAccepting(Boolean(data.isAcceptingMessages));
      setRole(data.role ?? DEFAULT_ROLE);
      setAgeConfirmed(data.ageConfirmed ?? true);
    } catch (error) {
      if (endDeadSession(error)) return;
      const axiosError = error as AxiosError<ApiResponse>;
      toast({
        title: 'Could not load your settings',
        description: axiosError.response?.data.message ?? FALLBACK_ERROR,
        variant: 'destructive',
      });
    }
  }, [toast, endDeadSession]);

  useEffect(() => {
    if (!username) return;
    fetchLatest('initial');
    fetchAcceptMessages();
  }, [username, fetchLatest, fetchAcceptMessages]);

  const handleAcceptChange = async (next: boolean) => {
    const previous = isAccepting;
    setIsAccepting(next);
    setIsSavingAccept(true);
    try {
      await axios.post<ApiResponse>('/api/accept-messages', { acceptMessages: next });
      toast({ title: next ? 'Accepting new notes' : 'Paused. Your link now shows a notice.' });
    } catch (error) {
      setIsAccepting(previous);
      if (endDeadSession(error)) return;
      const axiosError = error as AxiosError<ApiResponse>;
      toast({
        title: 'Could not update the setting',
        description: axiosError.response?.data.message ?? FALLBACK_ERROR,
        variant: 'destructive',
      });
    } finally {
      setIsSavingAccept(false);
    }
  };

  const confirmAge = async () => {
    setIsConfirmingAge(true);
    try {
      await axios.post<ApiResponse>('/api/confirm-age');
      setAgeConfirmed(true);
    } catch (error) {
      if (endDeadSession(error)) return;
      const axiosError = error as AxiosError<ApiResponse>;
      toast({
        title: 'Could not save that',
        description: axiosError.response?.data.message ?? FALLBACK_ERROR,
        variant: 'destructive',
      });
    } finally {
      setIsConfirmingAge(false);
    }
  };

  const handleRoleChange = async (next: Role) => {
    const previous = role;
    setRole(next);
    setIsSavingRole(true);
    try {
      await axios.post<ApiResponse>('/api/role', { role: next });
      toast({ title: `Prompts updated for ${ROLE_LABELS[next].toLowerCase()}` });
    } catch (error) {
      setRole(previous);
      if (endDeadSession(error)) return;
      const axiosError = error as AxiosError<ApiResponse>;
      toast({
        title: 'Could not update your prompts',
        description: axiosError.response?.data.message ?? FALLBACK_ERROR,
        variant: 'destructive',
      });
    } finally {
      setIsSavingRole(false);
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(profileUrl);
      setCopied(true);
    } catch {
      toast({
        title: 'Copy failed',
        description: 'Select the link and copy it manually.',
        variant: 'destructive',
      });
    }
  };

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const deleteAllMessages = async () => {
    setIsDeletingAll(true);
    try {
      const { data } = await axios.delete<ApiResponse>('/api/delete-messages');
      setMessages([]);
      setTotal(0);
      setHasMore(false);
      const count = data.deleted ?? total;
      toast({ title: `Deleted ${count} ${count === 1 ? 'note' : 'notes'}` });
    } catch (error) {
      if (endDeadSession(error)) return;
      const axiosError = error as AxiosError<ApiResponse>;
      toast({
        title: 'Could not delete your notes',
        description: axiosError.response?.data.message ?? FALLBACK_ERROR,
        variant: 'destructive',
      });
    } finally {
      setIsDeletingAll(false);
    }
  };

  const handleDeleteMessage = (messageId: string) => {
    const remaining = messages.filter((m) => String(m._id) !== messageId);
    setMessages(remaining);
    setTotal((current) => Math.max(0, current - 1));
    // Every visible note was deleted but older ones exist: bring the next batch forward.
    if (remaining.length === 0 && hasMore) fetchLatest('silent');
  };

  const summary = isLoadingMessages
    ? 'Loading your notes…'
    : total === 0
      ? 'No notes yet'
      : `${total} ${total === 1 ? 'note' : 'notes'} · newest first`;
  const nextBatch = Math.min(BATCH_SIZE, Math.max(0, total - messages.length));

  // Accounts created before the sign-up gate existed were never asked, so they are
  // asked here. Writing the timestamp for them in a migration would have invented a
  // confirmation nobody gave.
  if (ageConfirmed === false) {
    return (
      <main className="flex-1">
        <div className="mx-auto w-full max-w-lg px-4 py-16 md:px-6">
          <div className="rounded-xl border border-leaf bg-white p-6 shadow-sm md:p-8">
            <ShieldCheck className="h-7 w-7 text-olive" aria-hidden="true" />
            <h1 className="mt-4 font-display text-2xl font-bold text-stone-900">
              One quick confirmation
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-stone-600">
              Anonify is now for people aged 18 and over, and we have published Terms and a
              Privacy Policy. Your inbox was created before either existed, so we need to ask
              once before you carry on.
            </p>
            <p className="mt-3 text-sm leading-relaxed text-stone-600">
              Please read the{' '}
              <Link href="/terms" className="font-medium text-olive underline underline-offset-2">
                Terms
              </Link>{' '}
              and the{' '}
              <Link
                href="/privacy"
                className="font-medium text-olive underline underline-offset-2"
              >
                Privacy Policy
              </Link>
              . Your notes and your link are untouched in the meantime.
            </p>
            <Button
              onClick={confirmAge}
              disabled={isConfirmingAge}
              className="mt-6 w-full bg-clay text-white hover:bg-clay-dark"
            >
              {isConfirmingAge ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                  Saving…
                </>
              ) : (
                'I am 18 or older, and I agree'
              )}
            </Button>
            <p className="mt-3 text-xs text-stone-500">
              Under 18? Please sign out and write to hello@anonify.in, and the account will be
              removed.
            </p>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="flex-1">
      <div className="mx-auto w-full max-w-6xl px-4 py-8 md:px-6 md:py-10">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="h-5 text-sm font-medium text-olive">{username ? `@${username}` : ''}</p>
            <h1 className="mt-1 font-display text-3xl font-bold text-stone-900 md:text-4xl">
              Your inbox
            </h1>
            <p className="mt-2 text-sm text-stone-600">{summary}</p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              onClick={() => setSettingsOpen(true)}
              aria-label="Settings"
              className="border-leaf bg-white text-stone-700 hover:bg-stone-100 hover:text-stone-900"
            >
              <Settings className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button
              variant="outline"
              onClick={() => fetchLatest('visible')}
              disabled={isRefreshing || isLoadingMessages}
              className="border-leaf bg-white text-stone-700 hover:bg-stone-100 hover:text-stone-900"
            >
              {isRefreshing ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCcw className="mr-2 h-4 w-4" aria-hidden="true" />
              )}
              Refresh
            </Button>
            {total > 0 && !isLoadingMessages && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    variant="ghost"
                    disabled={isDeletingAll || isRefreshing}
                    className="text-stone-600 hover:bg-red-50 hover:text-red-600 focus-visible:text-red-600"
                  >
                    {isDeletingAll ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Trash2 className="mr-2 h-4 w-4" aria-hidden="true" />
                    )}
                    Delete all
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>
                      {total === 1 ? 'Delete your only note?' : `Delete all ${total} notes?`}
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                      Every note in your inbox will be removed permanently. Senders are not
                      notified, and this cannot be undone.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Keep them</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={deleteAllMessages}
                      className={buttonVariants({ variant: 'destructive' })}
                    >
                      Delete all
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </div>
        </header>

        <section
          aria-labelledby="share-heading"
          className="mt-8 rounded-xl border border-leaf bg-white p-5 shadow-sm md:p-6"
        >
          <div className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
            <ShareCard
              username={username ?? ''}
              profileUrl={profileUrl}
              copied={copied}
              onCopy={copyLink}
            />

            <div className="flex flex-col gap-3 md:w-72 md:shrink-0">
              <div className="flex items-start gap-3 rounded-lg border border-leaf bg-stone-50 p-4">
                <Switch
                  id="accepting"
                  checked={isAccepting ?? false}
                  disabled={isAccepting === null || isSavingAccept}
                  onCheckedChange={handleAcceptChange}
                  className="mt-0.5 data-[state=checked]:bg-olive"
                />
                <div className="min-w-0">
                  <Label htmlFor="accepting" className="text-sm font-semibold text-stone-900">
                    Accepting new notes
                  </Label>
                  <p className="mt-1 text-xs leading-relaxed text-stone-600">
                    {isAccepting === null
                      ? 'Checking…'
                      : isAccepting
                        ? 'Your link is live.'
                        : 'Paused. Senders see a “not accepting messages” notice.'}
                  </p>
                </div>
              </div>

              <div className="rounded-lg border border-leaf bg-stone-50 p-4">
                <Label htmlFor="role" className="text-sm font-semibold text-stone-900">
                  Who writes to you?
                </Label>
                <p className="mt-1 text-xs leading-relaxed text-stone-600">
                  Sets the starter prompts people see on your link, so nobody faces an empty box.
                </p>
                <select
                  id="role"
                  value={role ?? DEFAULT_ROLE}
                  disabled={role === null || isSavingRole}
                  onChange={(event) => handleRoleChange(event.target.value as Role)}
                  className="mt-3 h-10 w-full rounded-md border border-leaf bg-white px-2 text-sm text-stone-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-olive disabled:opacity-60"
                >
                  {ROLES.map((option) => (
                    <option key={option} value={option}>
                      {ROLE_LABELS[option]}
                    </option>
                  ))}
                </select>
                <p className="mt-2 text-xs text-stone-500">
                  {role === null ? 'Checking…' : ROLE_HINTS[role]}
                </p>
              </div>
            </div>
          </div>
        </section>

        <section aria-label="Notes" className="mt-8">
          {isLoadingMessages ? (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
              {[0, 1, 2].map((i) => (
                <li key={i} className="h-40 animate-pulse rounded-xl border border-leaf bg-white/70" />
              ))}
            </ul>
          ) : total === 0 ? (
            <div className="rounded-xl border border-dashed border-sage bg-white px-6 py-14 text-center">
              <h2 className="font-display text-2xl text-stone-900">Nothing here yet</h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-stone-600">
                Share your link with a few people. Notes land here the moment they are sent, and
                anything abusive is filtered out before you see it.
              </p>
              <Button
                onClick={copyLink}
                disabled={!profileUrl}
                className="mt-6 min-w-[9rem] bg-clay text-white hover:bg-clay-dark"
              >
                {copied ? 'Copied' : 'Copy your link'}
              </Button>
            </div>
          ) : (
            <>
              <ul
                aria-busy={isRefreshing}
                className={cn(
                  'grid gap-4 transition-opacity sm:grid-cols-2 lg:grid-cols-3',
                  isRefreshing && 'pointer-events-none opacity-60'
                )}
              >
                {messages.map((message, index) => (
                  <li
                    key={String(message._id)}
                    className="animate-in fade-in slide-in-from-bottom-2 fill-mode-both duration-300 motion-reduce:animate-none"
                    style={{ animationDelay: `${Math.min(index % BATCH_SIZE, 8) * 40}ms` }}
                  >
                    <MessageCard message={message} onMessageDelete={handleDeleteMessage} />
                  </li>
                ))}
              </ul>

              {(hasMore || total > BATCH_SIZE) && (
                <div className="mt-8 flex flex-col items-center gap-3 border-t border-leaf pt-6">
                  {hasMore ? (
                    <Button
                      variant="outline"
                      onClick={loadMore}
                      disabled={isLoadingMore}
                      className="min-w-[11rem] border-leaf bg-white text-stone-800 hover:bg-stone-100 hover:text-stone-900"
                    >
                      {isLoadingMore ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                          Loading…
                        </>
                      ) : (
                        `Load ${nextBatch} more…`
                      )}
                    </Button>
                  ) : (
                    <p className="text-sm text-stone-600">You&apos;re all caught up.</p>
                  )}
                  <p className="text-xs text-stone-500">
                    Showing <span className="tabular-nums">{messages.length}</span> of {total} notes
                  </p>
                </div>
              )}
            </>
          )}
        </section>

        <SettingsDrawer
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          username={username}
          email={session?.user?.email}
          profileUrl={profileUrl}
          copied={copied}
          onCopy={copyLink}
        />
      </div>
    </main>
  );
}
