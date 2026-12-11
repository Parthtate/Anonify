import dbConnect from '@/lib/dbConnect';
import UserModel from '@/model/User';
import { sendVerificationEmail } from '@/helpers/sendVerificationEmail';
import { clientIp, rateLimit, tooManyRequests } from '@/lib/rateLimit';
import { codeExpiry, newVerifyCode } from '@/lib/verification';

export const dynamic = 'force-dynamic';

// This sends mail, so it is capped exactly like sign-up. It can only ever reach an
// address that already signed up — the caller supplies a username, never an address
// — so it cannot be pointed at a stranger, but it can still burn the daily quota.
const PER_IP = { limit: 5, windowMs: 60 * 60 * 1000 };
const PER_USERNAME = { limit: 3, windowMs: 60 * 60 * 1000 };

// Same wording whether or not the account exists or still needs verifying. The
// person who legitimately needs this is already looking at their own username, so
// they lose nothing; anyone else learns nothing.
const ALWAYS = {
  success: true,
  message: 'If that account still needs verifying, a new code is on its way.',
};

export async function POST(request: Request) {
  await dbConnect();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ success: false, message: 'Invalid request' }, { status: 400 });
  }
  const { username } = (body ?? {}) as { username?: unknown };

  // A non-string would reach findOne as a query operator.
  if (typeof username !== 'string' || !username) {
    return Response.json({ success: false, message: 'Missing username' }, { status: 400 });
  }

  const byIp = await rateLimit(`resend:ip:${clientIp(request)}`, PER_IP.limit, PER_IP.windowMs);
  if (!byIp.ok) {
    return tooManyRequests('Too many requests. Please try again later.', byIp.retryAfterSeconds);
  }

  // Checked before the lookup so an over-quota answer cannot reveal that the
  // account exists, but only charged once a message actually goes out.
  const quota = await rateLimit(
    `resend:user:${username}`,
    PER_USERNAME.limit,
    PER_USERNAME.windowMs,
    { consume: false }
  );
  if (!quota.ok) {
    return tooManyRequests(
      'A new code was sent recently. Check your inbox, including spam.',
      quota.retryAfterSeconds
    );
  }

  try {
    // Only an account that is still waiting to verify. A verified one has no code
    // to reissue, and reissuing for it would be a way to spam a real inbox.
    const user = await UserModel.findOne(
      { username, isVerified: false },
      'username email'
    );

    if (user) {
      const verifyCode = newVerifyCode();
      // Targeted update rather than save(): save() validates the whole document, so
      // one unrelated missing field on an older row would block the reissue.
      await UserModel.updateOne(
        { _id: user._id },
        { $set: { verifyCode, verifyCodeExpiry: codeExpiry() } }
      );

      const sent = await sendVerificationEmail(user.email, user.username, verifyCode);
      if (sent.success) {
        await rateLimit(`resend:user:${username}`, PER_USERNAME.limit, PER_USERNAME.windowMs);
      } else {
        // Loud in the log, silent in the response: saying "could not send" here
        // would confirm the account exists.
        console.error(`Resend failed for a pending account: ${sent.message}`);
      }
    }

    return Response.json(ALWAYS, { status: 200 });
  } catch (error) {
    console.error('Error resending the verification code:', error);
    return Response.json(
      { success: false, message: 'Could not send a new code. Please try again.' },
      { status: 500 }
    );
  }
}
