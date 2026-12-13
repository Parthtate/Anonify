import bcrypt from 'bcryptjs';
import { getServerSession } from 'next-auth/next';
import { User } from 'next-auth';
import { authOptions } from '../auth/[...nextauth]/options';
import dbConnect from '@/lib/dbConnect';
import UserModel from '@/model/User';
import { rateLimit, tooManyRequests } from '@/lib/rateLimit';
import { changePasswordSchema } from '@/schemas/resetPasswordSchema';

export const dynamic = 'force-dynamic';

// A valid session plus the current password is the only way in, so cap the
// guessing like delete-account does. Keyed on the account, not the IP: a shared
// campus network must not lock everyone else out of changing their own password.
const ATTEMPTS = { limit: 5, windowMs: 60 * 60 * 1000 };

export async function POST(request: Request) {
  await dbConnect();

  const session = await getServerSession(authOptions);
  const user: User = session?.user;
  // _id is required, not just a session: Mongoose drops an undefined _id from a
  // filter, and the update below must never be able to match an arbitrary account.
  if (!session || !user?._id) {
    return Response.json({ success: false, message: 'Not authenticated' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ success: false, message: 'Invalid request' }, { status: 400 });
  }

  const parsed = changePasswordSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { success: false, message: parsed.error.issues[0].message },
      { status: 400 }
    );
  }

  // Charged after validation, so a malformed body cannot burn the hour's budget;
  // what the cap exists to slow down is guessing the current password.
  const attempts = await rateLimit(`changepw:${user._id}`, ATTEMPTS.limit, ATTEMPTS.windowMs);
  if (!attempts.ok) {
    return tooManyRequests(
      'Too many attempts. Please wait an hour and try again.',
      attempts.retryAfterSeconds
    );
  }

  try {
    const found = await UserModel.findById(user._id, 'password');

    // The session can outlive the account; 404 lets the client end the dead session.
    if (!found) {
      return Response.json(
        { success: false, message: 'This account no longer exists' },
        { status: 404 }
      );
    }

    if (!(await bcrypt.compare(parsed.data.currentPassword, found.password))) {
      return Response.json(
        { success: false, message: 'That password is not right' },
        { status: 400 }
      );
    }

    const password = await bcrypt.hash(parsed.data.password, 10);
    // Any outstanding reset link dies in the same update: a password chosen while
    // signed in supersedes a reset requested before it — and if the mailbox is the
    // thing that was compromised, the thief's unused link goes dead here too.
    await UserModel.updateOne(
      { _id: found._id },
      { $set: { password }, $unset: { resetTokenHash: 1, resetTokenExpiry: 1 } }
    );

    return Response.json({ success: true, message: 'Password changed.' }, { status: 200 });
  } catch (error) {
    console.error('Error changing password:', error);
    return Response.json(
      { success: false, message: 'Could not change the password. Please try again.' },
      { status: 500 }
    );
  }
}
