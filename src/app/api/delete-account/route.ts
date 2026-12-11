import bcrypt from 'bcryptjs';
import { getServerSession } from 'next-auth/next';
import { User } from 'next-auth';
import { authOptions } from '../auth/[...nextauth]/options';
import dbConnect from '@/lib/dbConnect';
import UserModel from '@/model/User';
import { purgeRateLimits, rateLimit, tooManyRequests } from '@/lib/rateLimit';
import { accountRateLimitKeys } from '@/lib/rateLimitKeys';

export const dynamic = 'force-dynamic';

// A valid session plus a password guess is the only way in, so cap the guessing.
// Keyed on the account, not the IP: a shared campus network must not lock everyone
// else out of deleting their own account.
const ATTEMPTS = { limit: 5, windowMs: 60 * 60 * 1000 };

// NextAuth picks the __Secure- name over HTTPS and the bare one otherwise. Both are
// cleared because the route cannot tell which one the browser holds, and expiring a
// cookie that was never set is a no-op. The JWT here carries only an id, a username
// and two flags, so it never grows large enough for NextAuth to chunk it.
const SESSION_COOKIES = ['next-auth.session-token', '__Secure-next-auth.session-token'];

const expireCookie = (name: string) =>
  `${name}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax` +
  (name.startsWith('__Secure-') ? '; Secure' : '');

/**
 * Deletes the account and everything attributable to it.
 *
 * Deliberately not deleted:
 *  - Reported note text. It carries no reporter, no recipient and no identifier, so
 *    there is no way to find which reports relate to this account and nothing
 *    personal to remove. The privacy policy says so explicitly.
 *  - IP-keyed rate-limit buckets. An address is shared, and clearing it would lift
 *    the flood limit for whoever else is behind it. They expire within the hour.
 */
export async function POST(request: Request) {
  await dbConnect();

  const session = await getServerSession(authOptions);
  const sessionUser: User = session?.user;
  if (!session || !sessionUser?._id) {
    return Response.json({ success: false, message: 'Not authenticated' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ success: false, message: 'Invalid request' }, { status: 400 });
  }
  const { password } = (body ?? {}) as { password?: unknown };

  if (typeof password !== 'string' || !password) {
    return Response.json(
      { success: false, message: 'Enter your password to confirm' },
      { status: 400 }
    );
  }

  const attempts = await rateLimit(
    `deleteaccount:${sessionUser._id}`,
    ATTEMPTS.limit,
    ATTEMPTS.windowMs
  );
  if (!attempts.ok) {
    return tooManyRequests(
      'Too many attempts. Please wait an hour and try again.',
      attempts.retryAfterSeconds
    );
  }

  try {
    // Read before deleting: the username and email are needed to find this
    // account's rate-limit buckets, and they are gone the moment the document is.
    const user = await UserModel.findById(sessionUser._id, 'username email password');

    // A session can outlive its account — the JWT stays valid in the browser until
    // it expires. Treat that as already done rather than an error.
    if (!user) {
      return Response.json(
        { success: false, message: 'This account no longer exists' },
        { status: 404 }
      );
    }

    if (!(await bcrypt.compare(password, user.password))) {
      return Response.json(
        { success: false, message: 'That password is not right' },
        { status: 400 }
      );
    }

    const { username, email } = user;

    // One operation: the notes are embedded in the document, so the inbox goes with
    // it. deletedCount guards the case where two requests race.
    const result = await UserModel.deleteOne({ _id: user._id });
    if (result.deletedCount === 0) {
      return Response.json(
        { success: false, message: 'This account no longer exists' },
        { status: 404 }
      );
    }

    // Best effort, and after the fact: the account is already gone, which is what
    // was asked for. A failure here is logged, never surfaced, and every bucket
    // expires on its own anyway.
    const purged = await purgeRateLimits(
      accountRateLimitKeys({ username, email, userId: String(user._id) })
    );

    console.log(`Account deleted. ${purged} rate-limit bucket(s) purged.`);

    const response = Response.json(
      { success: true, message: 'Your account and every note in it are gone.' },
      { status: 200 }
    );

    // The session is a stateless JWT, so it stays valid in the browser after the
    // account behind it is gone. Left alone, the middleware still sees a signed-in
    // user: /sign-in bounces to /dashboard, and the dashboard then fails every
    // request against a user that no longer exists. Killing the cookie here means
    // the session dies with the account even if the client never signs out.
    for (const name of SESSION_COOKIES) {
      response.headers.append('Set-Cookie', expireCookie(name));
    }
    return response;
  } catch (error) {
    console.error('Error deleting account:', error);
    return Response.json(
      { success: false, message: 'Could not delete the account. Please try again.' },
      { status: 500 }
    );
  }
}
