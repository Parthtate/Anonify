import mongoose from 'mongoose';
import { getServerSession } from 'next-auth/next';
import { User } from 'next-auth';
import { authOptions } from '../../auth/[...nextauth]/options';
import dbConnect from '@/lib/dbConnect';
import UserModel from '@/model/User';
import ReportModel from '@/model/Report';
import { offensiveProbability } from '@/lib/moderate.ts';
import { rateLimit, tooManyRequests } from '@/lib/rateLimit';

// Keyed on the account rather than the IP: reporting requires a session, and a
// shared campus network must not stop everyone else reporting.
const PER_USER = { limit: 30, windowMs: 60 * 60 * 1000 };

export async function POST(
  _request: Request,
  { params }: { params: { messageid: string } }
) {
  const messageId = params.messageid;
  await dbConnect();

  const session = await getServerSession(authOptions);
  const _user: User = session?.user;
  // _id is required, not just a session: Mongoose drops an undefined _id from a
  // filter, so findByIdAndUpdate(undefined) matches an arbitrary document.
  if (!session || !_user?._id) {
    return Response.json({ success: false, message: 'Not authenticated' }, { status: 401 });
  }

  if (!mongoose.Types.ObjectId.isValid(messageId)) {
    return Response.json(
      { success: false, message: 'Message not found or already gone' },
      { status: 404 }
    );
  }

  const attempts = await rateLimit(`report:${_user._id}`, PER_USER.limit, PER_USER.windowMs);
  if (!attempts.ok) {
    return tooManyRequests(
      'That is a lot of reports at once. Please try again later.',
      attempts.retryAfterSeconds
    );
  }

  try {
    // One operation removes the note and hands back its text: the projection returns
    // the pre-update document narrowed to just this message, so the content is
    // captured without a separate read that could race the removal.
    const previous = await UserModel.findOneAndUpdate(
      { _id: _user._id },
      { $pull: { messages: { _id: messageId } } },
      {
        new: false,
        projection: { messages: { $elemMatch: { _id: messageId } } },
      }
    );

    const reported = previous?.messages?.[0];
    if (!reported) {
      return Response.json(
        { success: false, message: 'Message not found or already gone' },
        { status: 404 }
      );
    }

    // The note is already out of the inbox by this point, which is what the person
    // asked for. If storing the label fails, that is logged and swallowed: losing one
    // training example is a far smaller harm than leaving an abusive note in place.
    try {
      await ReportModel.create({
        content: reported.content,
        score: offensiveProbability(reported.content),
        reportedAt: new Date(),
      });
    } catch (error) {
      console.error('Report stored but the label could not be saved:', error);
    }

    return Response.json(
      { success: true, message: 'Note reported and removed' },
      { status: 200 }
    );
  } catch (error) {
    console.error('Error reporting message:', error);
    return Response.json(
      { success: false, message: 'Could not report the note' },
      { status: 500 }
    );
  }
}
