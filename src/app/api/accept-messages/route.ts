import { getServerSession } from 'next-auth/next';
import { authOptions } from '../auth/[...nextauth]/options';
import dbConnect from '@/lib/dbConnect';
import UserModel from '@/model/User';
import { User } from 'next-auth';

// Never prerendered: both handlers need a live database and the caller's session.
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  // Connect to the database
  await dbConnect();

  const session = await getServerSession(authOptions);
  const user: User = session?.user;
  // _id is required, not just a session: Mongoose drops an undefined _id from a
  // filter, so findByIdAndUpdate(undefined) matches an arbitrary document.
  if (!session || !user?._id) {
    return Response.json(
      { success: false, message: 'Not authenticated' },
      { status: 401 }
    );
  }

  const userId = user._id;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ success: false, message: 'Invalid request' }, { status: 400 });
  }
  const { acceptMessages } = (body ?? {}) as { acceptMessages?: unknown };

  // Checked rather than cast: Mongoose would turn the string "no" into true, so an
  // inbox could be switched back on by a request that meant the opposite.
  if (typeof acceptMessages !== 'boolean') {
    return Response.json(
      { success: false, message: 'acceptMessages must be true or false' },
      { status: 400 }
    );
  }

  try {
    // Projected, and the document is not echoed back. Returning it whole sent the
    // caller their own bcrypt hash, email, live verification code, reset-token hash
    // and every note — into network logs and anything that captures XHR — to
    // confirm a boolean the client already knows.
    const updatedUser = await UserModel.findByIdAndUpdate(
      userId,
      { isAcceptingMessages: acceptMessages },
      { new: true, projection: { isAcceptingMessages: 1 } }
    );

    if (!updatedUser) {
      // User not found
      return Response.json(
        {
          success: false,
          message: 'Unable to find user to update message acceptance status',
        },
        { status: 404 }
      );
    }

    // Successfully updated message acceptance status
    return Response.json(
      {
        success: true,
        message: 'Message acceptance status updated successfully',
        isAcceptingMessages: updatedUser.isAcceptingMessages,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('Error updating message acceptance status:', error);
    return Response.json(
      { success: false, message: 'Error updating message acceptance status' },
      { status: 500 }
    );
  }
}


export async function GET() {
  // Connect to the database
  await dbConnect();

  // Get the user session
  const session = await getServerSession(authOptions);
  const user = session?.user;

  // _id is required, not just a session — see the POST handler above.
  if (!session || !user?._id) {
    return Response.json(
      { success: false, message: 'Not authenticated' },
      { status: 401 }
    );
  }

  try {
    // Retrieve the user from the database using the ID
    const foundUser = await UserModel.findById(user._id, 'isAcceptingMessages role ageConfirmedAt');

    if (!foundUser) {
      // User not found
      return Response.json(
        { success: false, message: 'User not found' },
        { status: 404 }
      );
    }

    // Return the user's message acceptance status
    return Response.json(
      {
        success: true,
        isAcceptingMessages: foundUser.isAcceptingMessages,
        role: foundUser.role,
        // Absent on accounts created before the sign-up gate existed.
        ageConfirmed: Boolean(foundUser.ageConfirmedAt),
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('Error retrieving message acceptance status:', error);
    return Response.json(
      { success: false, message: 'Error retrieving message acceptance status' },
      { status: 500 }
    );
  }
}
