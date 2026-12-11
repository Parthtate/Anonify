import mongoose from 'mongoose';
import UserModel from '@/model/User';
import { getServerSession } from 'next-auth/next';
import dbConnect from '@/lib/dbConnect';
import { User } from 'next-auth';
import { authOptions } from '../../auth/[...nextauth]/options';

export async function DELETE(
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
    return Response.json(
      { success: false, message: 'Not authenticated' },
      { status: 401 }
    );
  }

  // An id that is not an ObjectId makes Mongoose throw while casting the $pull,
  // which came back as a 500. There is no such note, so say that instead.
  if (!mongoose.Types.ObjectId.isValid(messageId)) {
    return Response.json(
      { message: 'Message not found or already deleted', success: false },
      { status: 404 }
    );
  }

  try {
    const updateResult = await UserModel.updateOne(
      { _id: _user._id },
      { $pull: { messages: { _id: messageId } } }
    );

    if (updateResult.modifiedCount === 0) {
      return Response.json(
        { message: 'Message not found or already deleted', success: false },
        { status: 404 }
      );
    }

    return Response.json(
      { message: 'Message deleted', success: true },
      { status: 200 }
    );
  } catch (error) {
    console.error('Error deleting message:', error);
    return Response.json(
      { message: 'Error deleting message', success: false },
      { status: 500 }
    );
  }
}
