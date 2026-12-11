import { getServerSession } from 'next-auth/next';
import { User } from 'next-auth';
import { authOptions } from '../auth/[...nextauth]/options';
import dbConnect from '@/lib/dbConnect';
import UserModel from '@/model/User';

// Needs a live database and the caller's session.
export const dynamic = 'force-dynamic';

/**
 * Records the 18+ affirmation for an account created before the sign-up gate
 * existed. Those accounts were never asked, and a migration that simply wrote a
 * timestamp would invent a consent nobody gave — so they are asked on next visit
 * instead. Already-confirmed accounts are left exactly as they are, so the stored
 * date stays the date it actually happened.
 */
export async function POST() {
  await dbConnect();

  const session = await getServerSession(authOptions);
  const user: User = session?.user;
  // _id is required, not just a session: Mongoose drops an undefined _id from a
  // filter, so findByIdAndUpdate(undefined) matches an arbitrary document.
  if (!session || !user?._id) {
    return Response.json({ success: false, message: 'Not authenticated' }, { status: 401 });
  }

  try {
    const updated = await UserModel.findOneAndUpdate(
      { _id: user._id, ageConfirmedAt: { $exists: false } },
      { $set: { ageConfirmedAt: new Date() } },
      { new: true, projection: { ageConfirmedAt: 1 } }
    );

    // No match means it was already recorded, which is a success from the caller's
    // point of view — not an error to surface.
    if (!updated) {
      const existing = await UserModel.findById(user._id, 'ageConfirmedAt');
      if (!existing) {
        return Response.json({ success: false, message: 'User not found' }, { status: 404 });
      }
    }

    return Response.json(
      { success: true, message: 'Thanks. Confirmation recorded.', ageConfirmed: true },
      { status: 200 }
    );
  } catch (error) {
    console.error('Error recording the age confirmation:', error);
    return Response.json(
      { success: false, message: 'Could not record that. Please try again.' },
      { status: 500 }
    );
  }
}
