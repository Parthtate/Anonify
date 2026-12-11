import dbConnect from '@/lib/dbConnect';
import UserModel from '@/model/User';
import { rateLimit, tooManyRequests } from '@/lib/rateLimit';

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

    // Check if the code is correct and not expired
    const isCodeValid = user.verifyCode === code;
    const isCodeNotExpired = new Date(user.verifyCodeExpiry) > new Date();

    // Spent only on a real wrong guess against a real account, which is the thing
    // the cap exists to slow down.
    if (!isCodeValid) {
      await rateLimit(`verify:${username}`, PER_USERNAME.limit, PER_USERNAME.windowMs);
    }

    if (isCodeValid && isCodeNotExpired) {
      // Update the user's verification status
      user.isVerified = true;
      await user.save();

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
            'Verification code has expired. Please sign up again to get a new code.',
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
