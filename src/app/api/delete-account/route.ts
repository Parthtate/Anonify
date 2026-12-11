import bcrypt from 'bcryptjs';
import { getServerSession } from 'next-auth/next';
import { User } from 'next-auth';
import { authOptions } from '../auth/[...nextauth]/options';
import dbConnect from '@/lib/dbConnect';
import UserModel from '@/model/User';
import { purgeRateLimits, rateLimit, tooManyRequests } from '@/lib/rateLimit';

export const dynamic = 'force-dynamic';

// A valid session plus a password guess is the only way in, so cap the guessing.
// Keyed on the account, not the IP: a shared campus network must not lock everyone
// else out of deleting their own account.
const ATTEMPTS = { limit: 5, windowMs: 60 * 60 * 1000 };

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
    const purged = await purgeRateLimits([
      // sign-in accepts either identifier, and lowercases before keying.
      `signin:${email.toLowerCase()}`,
      `signin:${username.toLowerCase()}`,
      `signup:email:${email}`,
      `forgot:email:${email}`,
      `verify:${username}`,
      `send:to:${username}`,
      `report:${user._id}`,
      `deleteaccount:${user._id}`,
    ]);

    console.log(`Account deleted. ${purged} rate-limit bucket(s) purged.`);

    return Response.json(
      { success: true, message: 'Your account and every note in it are gone.' },
      { status: 200 }
    );
  } catch (error) {
    console.error('Error deleting account:', error);
    return Response.json(
      { success: false, message: 'Could not delete the account. Please try again.' },
      { status: 500 }
    );
  }
}
