import dbConnect from '@/lib/dbConnect';
import UserModel from '@/model/User';
import { z } from 'zod';
import { usernameValidation } from '@/schemas/signUpSchema';
import { clientIp, rateLimit, tooManyRequests } from '@/lib/rateLimit';

const UsernameQuerySchema = z.object({
  username: usernameValidation,
});

// Never prerendered: this handler needs a live database and the request's query string.
export const dynamic = 'force-dynamic';

// Answering "is this name taken" is the point, so the oracle cannot be closed --
// but uncapped it enumerates every account on the service. The sign-up form
// debounces to roughly one call per name tried, so this is far above real use.
const PER_IP = { limit: 60, windowMs: 5 * 60 * 1000 };

export async function GET(request: Request) {
  await dbConnect();

  try {
    const { searchParams } = new URL(request.url);
    const queryParams = {
      username: searchParams.get('username'),
    };

    const result = UsernameQuerySchema.safeParse(queryParams);

    if (!result.success) {
      const usernameErrors = result.error.format().username?._errors || [];
      return Response.json(
        {
          success: false,
          message:
            usernameErrors?.length > 0
              ? usernameErrors.join(', ')
              : 'Invalid query parameters',
        },
        { status: 400 }
      );
    }

    // Charged after validation so a malformed query cannot burn a real visitor's budget.
    const quota = await rateLimit(`username:ip:${clientIp(request)}`, PER_IP.limit, PER_IP.windowMs);
    if (!quota.ok) {
      return tooManyRequests(
        'Too many username checks. Please wait a few minutes.',
        quota.retryAfterSeconds
      );
    }

    const { username } = result.data;

    // Any holder counts, verified or not — sign-up rejects a taken username either
    // way, and claiming it is free here only to fail there is worse than saying no.
    const existingUser = await UserModel.findOne({ username }, '_id');

    if (existingUser) {
      return Response.json(
        {
          success: false,
          message: 'Username is already taken',
        },
        { status: 200 }
      );
    }

    return Response.json(
      {
        success: true,
        message: 'Username is unique',
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('Error checking username:', error);
    return Response.json(
      {
        success: false,
        message: 'Error checking username',
      },
      { status: 500 }
    );
  }
}
