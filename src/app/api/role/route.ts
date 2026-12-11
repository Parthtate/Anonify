import { getServerSession } from 'next-auth/next';
import { User } from 'next-auth';
import { authOptions } from '../auth/[...nextauth]/options';
import dbConnect from '@/lib/dbConnect';
import UserModel from '@/model/User';
import { isRole } from '@/lib/prompts';

// Needs a live database and the caller's session.
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  await dbConnect();

  const session = await getServerSession(authOptions);
  const user: User = session?.user;
  // _id is required, not just a session: Mongoose drops an undefined _id from a
  // filter, so findByIdAndUpdate(undefined) matches an arbitrary document.
  if (!session || !user?._id) {
    return Response.json({ success: false, message: 'Not authenticated' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ success: false, message: 'Invalid request' }, { status: 400 });
  }
  const { role } = (body ?? {}) as { role?: unknown };

  // Checked against the list rather than cast: an unrecognised value would be stored
  // and then quietly fall back to the default pool on every page view, which looks
  // like the setting simply not working.
  if (!isRole(role)) {
    return Response.json({ success: false, message: 'Unknown role' }, { status: 400 });
  }

  try {
    const updated = await UserModel.findByIdAndUpdate(user._id, { role }, { new: true, projection: { role: 1 } });
    if (!updated) {
      return Response.json({ success: false, message: 'User not found' }, { status: 404 });
    }
    return Response.json({ success: true, message: 'Role updated', role: updated.role }, { status: 200 });
  } catch (error) {
    console.error('Error updating role:', error);
    return Response.json({ success: false, message: 'Could not update the role' }, { status: 500 });
  }
}
