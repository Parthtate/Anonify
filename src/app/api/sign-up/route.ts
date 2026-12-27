import dbConnect from '@/lib/dbConnect';
import UserModel from '@/model/User';
import bcrypt from 'bcryptjs';
import { sendVerificationEmail } from '@/helpers/sendVerificationEmail';
import { clientIp, rateLimit, tooManyRequests } from '@/lib/rateLimit';
import { signUpSchema } from '@/schemas/signUpSchema';
import { baseUrl } from '@/lib/baseUrl';
import {
  CODE_TTL_MS,
  SIGNUP_TICKET_COOKIE,
  codeExpiry,
  hashSignupTicket,
  newSignupTicket,
  newVerifyCode,
} from '@/lib/verification';

// This endpoint sends mail to any address given to it, so it is capped per address
// as well as per IP: otherwise it can be used to spam a stranger and burn the
// provider's daily quota, blocking real sign-ups.
const PER_IP = { limit: 5, windowMs: 60 * 60 * 1000 };
const PER_EMAIL = { limit: 3, windowMs: 60 * 60 * 1000 };

export async function POST(request: Request) {
  await dbConnect();

  try {
    // Public endpoint: validate before anything reaches the database. This used to
    // pass raw JSON straight to Mongoose, so a 500-character username or an empty
    // password was only rejected by the browser form, and the email was stored with
    // whatever casing was typed.
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json({ success: false, message: 'Invalid request' }, { status: 400 });
    }

    const parsed = signUpSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        { success: false, message: parsed.error.issues[0].message },
        { status: 400 }
      );
    }
    // confirmedAdult is validated by the schema above; its timestamp is the record of it.
    const { username, email, password } = parsed.data;

    const byIp = await rateLimit(`signup:ip:${clientIp(request)}`, PER_IP.limit, PER_IP.windowMs);
    if (!byIp.ok) {
      return tooManyRequests(
        'Too many sign-up attempts. Please try again later.',
        byIp.retryAfterSeconds
      );
    }

    const byEmail = await rateLimit(`signup:email:${email}`, PER_EMAIL.limit, PER_EMAIL.windowMs);
    if (!byEmail.ok) {
      return tooManyRequests(
        'We have already sent several codes to that address. Check your inbox, including spam.',
        byEmail.retryAfterSeconds
      );
    }

    const existingByEmail = await UserModel.findOne({ email });
    if (existingByEmail?.isVerified) {
      return Response.json(
        { success: false, message: 'User already exists with this email' },
        { status: 400 }
      );
    }

    // Checked regardless of verification status. Only looking at verified accounts
    // let the insert below hit the unique index instead, which surfaced as a generic
    // 500 — the username was taken either way, so say so plainly.
    const existingByUsername = await UserModel.findOne({ username }, '_id');
    if (
      existingByUsername &&
      String(existingByUsername._id) !== String(existingByEmail?._id ?? '')
    ) {
      return Response.json(
        { success: false, message: 'Username is already taken' },
        { status: 400 }
      );
    }

    const verifyCode = newVerifyCode();
    const hashedPassword = await bcrypt.hash(password, 10);
    const verifyCodeExpiry = codeExpiry();
    // Set only if this request creates the account; see SIGNUP_TICKET_COOKIE.
    let signupTicket: string | undefined;

    try {
      if (existingByEmail) {
        // Same address, never verified: re-issue the code and nothing else.
        //
        // The username and password are deliberately NOT rewritten. Until the code
        // is entered nothing proves the requester owns this address, so anyone who
        // knew it could rename the pending account, set their own password, release
        // the original username and break the real owner's verification link — the
        // code is looked up by username. Re-issuing only the code is safe because
        // it goes to the address itself.
        existingByEmail.verifyCode = verifyCode;
        existingByEmail.verifyCodeExpiry = verifyCodeExpiry;
        // Set once, never overwritten: the stored date is evidence of when the
        // person was actually asked.
        if (!existingByEmail.ageConfirmedAt) existingByEmail.ageConfirmedAt = new Date();
        await existingByEmail.save();
      } else {
        signupTicket = newSignupTicket();
        await UserModel.create({
          username,
          email,
          password: hashedPassword,
          verifyCode,
          verifyCodeExpiry,
          ageConfirmedAt: new Date(),
          signupTicketHash: hashSignupTicket(signupTicket),
          signupTicketExpiry: verifyCodeExpiry,
          isVerified: false,
          isAcceptingMessages: true,
          messages: [],
        });
      }
    } catch (error) {
      // Two sign-ups racing for the same username or email: the loser hits the
      // unique index. A retry is the honest answer, not "something went wrong".
      if ((error as { code?: number }).code === 11000) {
        return Response.json(
          {
            success: false,
            message: 'That username or email was just taken. Please try again.',
          },
          { status: 409 }
        );
      }
      throw error;
    }

    // The username the code actually lives on. On the re-issue path that is the
    // pending account's original name, and the email's one-tap link must carry it:
    // building the link from the just-typed username pointed at /verify/<name>
    // for an account that does not exist, so the code could never be entered.
    const codeUsername = existingByEmail?.username ?? username;

    const emailResponse = await sendVerificationEmail(email, codeUsername, verifyCode);
    if (!emailResponse.success) {
      return Response.json(
        { success: false, message: emailResponse.message },
        { status: 500 }
      );
    }

    if (codeUsername !== username) {
      // Nothing was registered under the typed username, and saying otherwise sent
      // the browser to /verify/<typed-name> — "User not found", and a resend button
      // that posts the same wrong name: a dead end. The real username stays out of
      // this response — it goes only to the account's own inbox — because anyone
      // who knows an email address must not be able to learn the username behind it.
      return Response.json(
        {
          success: false,
          message:
            'This email already has an inbox waiting to be verified. We just sent it a fresh code — open the link in that email to finish.',
        },
        { status: 409 }
      );
    }

    // Secure on an https origin only, the same rule next-auth applies to its own
    // cookies, so local http development and the e2e suite still carry it.
    const ticketCookie =
      signupTicket &&
      `${SIGNUP_TICKET_COOKIE}=${signupTicket}; Path=/; Max-Age=${CODE_TTL_MS / 1000}; HttpOnly; SameSite=Lax` +
        (baseUrl()?.startsWith('https://') ? '; Secure' : '');

    return Response.json(
      {
        success: true,
        message: 'User registered successfully. Please verify your account.',
      },
      { status: 201, headers: ticketCookie ? { 'Set-Cookie': ticketCookie } : undefined }
    );
  } catch (error) {
    console.error('Error registering user:', error);
    return Response.json(
      { success: false, message: 'Error registering user' },
      { status: 500 }
    );
  }
}
