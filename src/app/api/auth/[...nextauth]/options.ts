import { NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import bcrypt from 'bcryptjs';
import dbConnect from '@/lib/dbConnect';
import UserModel from '@/model/User';
import { clientIp, rateLimit } from '@/lib/rateLimit';
import { hashSignupTicket, ticketFromCookies } from '@/lib/verification';

// Caps password guessing. Keyed on the identifier rather than the IP so that a
// shared campus or office network cannot lock everyone out at once.
const SIGN_IN_ATTEMPTS = { limit: 10, windowMs: 15 * 60 * 1000 };
// Sign-up allows five accounts per IP an hour, so twenty redemptions is never a
// real user's ceiling; it only caps hammering the endpoint with made-up tickets.
const TICKET_ATTEMPTS = { limit: 20, windowMs: 15 * 60 * 1000 };

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      id: 'credentials',
      name: 'Credentials',
      // Must match what the sign-in form posts: one field accepting either email or username.
      credentials: {
        identifier: { label: 'Email or username', type: 'text' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials): Promise<any> {
        const identifier = credentials?.identifier;
        const password = credentials?.password;
        if (typeof identifier !== 'string' || typeof password !== 'string') return null;

        await dbConnect();

        // Trimmed before it is used for anything. Keying the limiter on the raw
        // string made every whitespace padding a separate bucket, so " name",
        // "name " and "name" each got their own ten attempts — a brute-force
        // bypass — and account deletion then missed the padded buckets because it
        // only knows the real username.
        const trimmed = identifier.trim();

        const attempts = await rateLimit(
          `signin:${trimmed.toLowerCase()}`,
          SIGN_IN_ATTEMPTS.limit,
          SIGN_IN_ATTEMPTS.windowMs
        );
        if (!attempts.ok) {
          throw new Error('Too many sign-in attempts. Please wait 15 minutes and try again.');
        }

        // The email is matched lowercase because that is how it is stored; the
        // username is matched verbatim because /u/<username> is case-sensitive.
        // Signing in by email with a capital letter used to report a wrong password.
        const user = await UserModel.findOne({
          $or: [{ email: trimmed.toLowerCase() }, { username: trimmed }],
        });

        // Deliberately identical for "no such account" and "wrong password", so the
        // form cannot be used to discover which usernames or emails are registered.
        const genericFailure = 'That username or password is not right.';
        if (!user) throw new Error(genericFailure);
        // Password before verification status: answering "verify your email first"
        // to any password would tell anyone probing an identifier that an
        // unverified account exists. Only the account's owner — someone who knows
        // the password — learns that.
        if (!(await bcrypt.compare(password, user.password))) {
          throw new Error(genericFailure);
        }
        if (!user.isVerified) {
          // Names the recovery without naming the account: the verify page can
          // issue a fresh code, but its URL carries the username, and the
          // identifier typed here may have been the email address.
          throw new Error(
            'Please verify your email first. Open the link in your sign-up email — you can send yourself a new code from there.'
          );
        }
        return user;
      },
    }),
    // Signs in the browser that created the account once its email is verified, so
    // a new user is not asked again for the password they just set. Why it is bound
    // to that browser, and only issued at creation: SIGNUP_TICKET_COOKIE.
    CredentialsProvider({
      id: 'signup-ticket',
      name: 'Sign-up ticket',
      credentials: {},
      async authorize(_credentials, req): Promise<any> {
        const headers = new Headers(req?.headers as Record<string, string> | undefined);
        await dbConnect();

        const attempts = await rateLimit(
          `ticket:ip:${clientIp({ headers })}`,
          TICKET_ATTEMPTS.limit,
          TICKET_ATTEMPTS.windowMs
        );
        if (!attempts.ok) return null;

        const ticket = ticketFromCookies(headers.get('cookie'));
        if (!ticket) return null;

        // Found and erased in one atomic write, so a ticket works exactly once: a
        // shared computer signed out afterwards cannot be signed back in with it.
        return UserModel.findOneAndUpdate(
          {
            signupTicketHash: hashSignupTicket(ticket),
            signupTicketExpiry: { $gt: new Date() },
            isVerified: true,
          },
          { $unset: { signupTicketHash: 1, signupTicketExpiry: 1 } },
          { new: true }
        );
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token._id = user._id?.toString(); // Convert ObjectId to string
        token.isVerified = user.isVerified;
        token.isAcceptingMessages = user.isAcceptingMessages;
        token.username = user.username;
      }
      return token;
    },
    async session({ session, token }) {
      if (token) {
        session.user._id = token._id;
        session.user.isVerified = token.isVerified;
        session.user.isAcceptingMessages = token.isAcceptingMessages;
        session.user.username = token.username;
      }
      return session;
    },
  },
  session: {
    strategy: 'jwt',
    // Resetting a password cannot invalidate a JWT that is already issued — it is
    // stateless, and checking a revocation list would cost a database read on every
    // request. Seven days instead of the 30-day default bounds how long a stolen
    // cookie outlives a reset. A real revoke needs a token version on the user.
    maxAge: 7 * 24 * 60 * 60,
  },
  secret: process.env.NEXTAUTH_SECRET,
  pages: {
    signIn: '/sign-in',
  },
};
