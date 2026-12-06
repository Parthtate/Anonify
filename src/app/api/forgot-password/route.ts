import crypto from 'crypto';
import dbConnect from '@/lib/dbConnect';
import UserModel from '@/model/User';
import { sendPasswordResetEmail } from '@/helpers/sendPasswordResetEmail';
import { clientIp, rateLimit, tooManyRequests } from '@/lib/rateLimit';
import { forgotPasswordSchema } from '@/schemas/resetPasswordSchema';

const PER_IP = { limit: 5, windowMs: 60 * 60 * 1000 };
const PER_EMAIL = { limit: 3, windowMs: 60 * 60 * 1000 };
const TOKEN_TTL_MS = 60 * 60 * 1000;

// Identical response whether or not the address exists, so this endpoint cannot be
// used to find out who has an account. Every path below returns exactly this once
// the input is valid — including a mail-provider failure, which would otherwise
// answer 500 for a real account and 200 for an unknown one.
const ALWAYS = {
  success: true,
  message: 'If that email has an inbox, a reset link is on its way.',
};

export async function POST(request: Request) {
  await dbConnect();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ success: false, message: 'Invalid request' }, { status: 400 });
  }

  // The schema lowercases and trims, which is what makes the lookup below match
  // what sign-up stored.
  const parsed = forgotPasswordSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { success: false, message: parsed.error.issues[0].message },
      { status: 400 }
    );
  }
  const { email } = parsed.data;

  const byIp = await rateLimit(`forgot:ip:${clientIp(request)}`, PER_IP.limit, PER_IP.windowMs);
  if (!byIp.ok) {
    return tooManyRequests('Too many reset requests. Please try again later.', byIp.retryAfterSeconds);
  }

  // Checked before the lookup so an over-quota answer cannot reveal that the
  // address exists, but only charged after a message actually goes out: mistyping
  // your own address twice used to spend the budget and leave the third, correct
  // attempt refused with no email ever sent.
  const quota = await rateLimit(`forgot:email:${email}`, PER_EMAIL.limit, PER_EMAIL.windowMs, {
    consume: false,
  });
  if (!quota.ok) {
    return tooManyRequests(
      'A reset link was already sent recently. Check your inbox, including spam.',
      quota.retryAfterSeconds
    );
  }

  try {
    const user = await UserModel.findOne({ email, isVerified: true }, 'email username');
    if (user) {
      // The raw token goes only into the email; the database keeps a hash of it.
      const token = crypto.randomBytes(32).toString('hex');
      const resetTokenHash = crypto.createHash('sha256').update(token).digest('hex');

      // Targeted update rather than save(): save() validates the whole document,
      // so an unrelated required field missing on an older row would block the
      // token write and fail the reset for a legitimate account.
      await UserModel.updateOne(
        { _id: user._id },
        { $set: { resetTokenHash, resetTokenExpiry: new Date(Date.now() + TOKEN_TTL_MS) } }
      );

      const sent = await sendPasswordResetEmail(user.email, user.username, token);
      if (sent.success) {
        await rateLimit(`forgot:email:${email}`, PER_EMAIL.limit, PER_EMAIL.windowMs);
      } else {
        // Loud in the log, silent in the response: saying "could not send" here
        // would confirm the address is registered.
        console.error(`Password reset email failed for a registered address: ${sent.message}`);
      }
    }
    return Response.json(ALWAYS, { status: 200 });
  } catch (error) {
    console.error('Error starting password reset:', error);
    return Response.json(
      { success: false, message: 'Could not start the reset. Please try again.' },
      { status: 500 }
    );
  }
}
