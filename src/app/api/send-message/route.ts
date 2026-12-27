import mongoose from 'mongoose';
import UserModel from '@/model/User';
import dbConnect from '@/lib/dbConnect';
import { isOffensive } from '@/lib/moderate.ts';
import { clientIp, rateLimit, tooManyRequests } from '@/lib/rateLimit';
import { messageSchema } from '@/schemas/messageSchema';

// Generous per-IP cap: a whole college or office can share one public IP, so the
// per-recipient cap below is what actually protects an inbox from flooding.
const PER_IP = { limit: 30, windowMs: 5 * 60 * 1000 };
const PER_RECIPIENT = { limit: 40, windowMs: 60 * 60 * 1000 };

export async function POST(request: Request) {
  await dbConnect();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ message: 'Invalid request', success: false }, { status: 400 });
  }
  const { username, content } = (body ?? {}) as { username?: unknown; content?: unknown };

  // Public, unauthenticated endpoint — validate before touching the database.
  // A non-string username would reach findOne as a query operator.
  if (typeof username !== 'string') {
    return Response.json(
      { message: 'Invalid username', success: false },
      { status: 400 }
    );
  }

  const parsed = messageSchema.safeParse({ content });
  if (!parsed.success) {
    return Response.json(
      { message: parsed.error.issues[0].message, success: false },
      { status: 400 }
    );
  }

  const byIp = await rateLimit(`send:ip:${clientIp(request)}`, PER_IP.limit, PER_IP.windowMs);
  if (!byIp.ok) {
    return tooManyRequests(
      'You are sending notes very quickly. Please wait a few minutes and try again.',
      byIp.retryAfterSeconds
    );
  }

  try {
    // isVerified matches what /u/[username] shows: that page calls an unverified
    // account non-existent, so this endpoint must not quietly deliver to one.
    // The projection keeps the whole messages array from being loaded to append one.
    const user = await UserModel.findOne(
      { username, isVerified: true },
      'username isAcceptingMessages'
    ).exec();
    if (!user) {
      return Response.json(
        { message: 'User not found', success: false },
        { status: 404 }
      );
    }

    // Check if the user is accepting messages
    if (!user.isAcceptingMessages) {
      return Response.json(
        { message: 'User is not accepting messages', success: false },
        { status: 403 }
      );
    }

    // Before the per-recipient cap, not after: a blocked note never arrives, so it
    // must not spend the inbox's budget. Otherwise a few minutes of abuse that is
    // never delivered locks real senders out for the hour. The per-IP cap above
    // still bounds how often one sender can run the classifier.
    if (isOffensive(parsed.data.content)) {
      return Response.json(
        {
          message: 'Your message contains inappropriate content and cannot be sent.',
          success: false,
        },
        { status: 400 }
      );
    }

    const byRecipient = await rateLimit(
      `send:to:${user.username}`,
      PER_RECIPIENT.limit,
      PER_RECIPIENT.windowMs
    );
    if (!byRecipient.ok) {
      return tooManyRequests(
        `@${user.username} has received a lot of notes in the last hour. Try again later.`,
        byRecipient.retryAfterSeconds
      );
    }

    // One atomic $push rather than load-append-save. Two notes arriving at once
    // used to race on the in-memory array and the second save could overwrite the
    // first, silently losing a note. The _id is set explicitly because the delete
    // and pagination paths both key off it.
    const result = await UserModel.updateOne(
      { _id: user._id, isAcceptingMessages: true },
      {
        $push: {
          messages: {
            _id: new mongoose.Types.ObjectId(),
            content: parsed.data.content,
            createdAt: new Date(),
          },
        },
      }
    );

    // Matched nothing: between the check above and this write the recipient either
    // paused their inbox or deleted the account. Telling someone to try later when
    // the inbox no longer exists sends them back to a link that will never work.
    if (result.matchedCount === 0) {
      const stillThere = await UserModel.exists({ _id: user._id });
      return stillThere
        ? Response.json({ message: 'User is not accepting messages', success: false }, { status: 403 })
        : Response.json({ message: 'User not found', success: false }, { status: 404 });
    }

    return Response.json(
      { message: 'Message sent successfully', success: true },
      { status: 201 }
    );
  } catch (error) {
    console.error('Error adding message:', error);
    return Response.json(
      { message: 'Internal server error', success: false },
      { status: 500 }
    );
  }
}
