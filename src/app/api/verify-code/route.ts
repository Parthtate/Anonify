import dbConnect from '@/lib/dbConnect';
import UserModel from '@/model/User';
import { rateLimit, tooManyRequests } from '@/lib/rateLimit';
import { TICKET_AFTER_VERIFY_MS, hashSignupTicket, ticketFromCookies } from '@/lib/verification';

// A 6-digit code is brute-forceable without a cap on attempts.
const PER_USERNAME = { limit: 10, windowMs: 60 * 60 * 1000 };

export async function POST(request: Request) {
  // Connect to the database
  await dbConnect();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ success: false, message: 'Invalid request' }, { status: 400 });
  }

  try {
    const { username, code } = (body ?? {}) as { username?: unknown; code?: unknown };
    // Next already decoded the route parameter, so decoding again here turned a
    // literal % in a username into a URIError and a 500.
    if (typeof username !== 'string' || !username) {
      return Response.json(
        { success: false, message: 'Missing username' },
        { status: 400 }
      );
    }

    // Checked without spending the budget. Consuming here meant ten posts with a
    // guessed username — they are public — could burn a stranger's ten attempts
    // before their one-hour code had any chance of being used.
    const attempts = await rateLimit(
      `verify:${username}`,
      PER_USERNAME.limit,
      PER_USERNAME.windowMs,
      { consume: false }
    );
    if (!attempts.ok) {
      return tooManyRequests(
        'Too many verification attempts. Please wait an hour and try again.',
        attempts.retryAfterSeconds
      );
    }
    const user = await UserModel.findOne({ username });

    if (!user) {
      return Response.json(
        { success: false, message: 'User not found' },
        { status: 404 }
      );
    }

    // Idempotent: the code is cleared once it is spent, so a refresh or a second
    // click on the email link would otherwise read as a wrong -- then, after an
    // hour, an expired -- code, and resend-code only answers unverified accounts.
    // That combination was a dead end with no way out of it.
    if (user.isVerified) {
      return Response.json(
        { success: true, message: 'Account verified successfully' },
        { status: 200 }
      );
    }

    // Check if the code is correct and not expired
    const isCodeValid = user.verifyCode === code;
    const isCodeNotExpired =
      !!user.verifyCodeExpiry && new Date(user.verifyCodeExpiry) > new Date();

    // Spent only on a real wrong guess against a real account, which is the thing
    // the cap exists to slow down.
    if (!isCodeValid) {
      await rateLimit(`verify:${username}`, PER_USERNAME.limit, PER_USERNAME.windowMs);
    }

    if (isCodeValid && isCodeNotExpired) {
      // Unset, not kept: the Privacy Policy lists this code's lifetime as one hour,
      // and save() on the loaded document would also write back every other field.
      //
      // The sign-up ticket survives only if this request comes from the browser that
      // holds it; verified anywhere else, it dies in the same write. Otherwise a
      // browser left with it could open the verify page, which answers a verified
      // account with success before looking at the code, and be signed in.
      const ticket = ticketFromCookies(request.headers.get('cookie'));
      const sameBrowser =
        !!ticket && !!user.signupTicketHash && hashSignupTicket(ticket) === user.signupTicketHash;
      await UserModel.updateOne(
        { _id: user._id },
        sameBrowser
          ? {
              $set: {
                isVerified: true,
                signupTicketExpiry: new Date(
                  Math.min(
                    user.signupTicketExpiry?.getTime() ?? 0,
                    Date.now() + TICKET_AFTER_VERIFY_MS
                  )
                ),
              },
              $unset: { verifyCode: 1, verifyCodeExpiry: 1 },
            }
          : {
              $set: { isVerified: true },
              $unset: {
                verifyCode: 1,
                verifyCodeExpiry: 1,
                signupTicketHash: 1,
                signupTicketExpiry: 1,
              },
            }
      );

      return Response.json(
        { success: true, message: 'Account verified successfully' },
        { status: 200 }
      );
    } else if (!isCodeNotExpired) {
      // Code has expired
      return Response.json(
        {
          success: false,
          message:
            'That code has expired. Use “Send me a new code” below to get a fresh one.',
        },
        { status: 400 }
      );
    } else {
      // Code is incorrect
      return Response.json(
        { success: false, message: 'Incorrect verification code' },
        { status: 400 }
      );
    }
  } catch (error) {
    console.error('Error verifying user:', error);
    return Response.json(
      { success: false, message: 'Error verifying user' },
      { status: 500 }
    );
  }
}
