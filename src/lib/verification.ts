import { createHash, randomBytes, randomInt } from 'crypto';

/**
 * The sign-up verification code, defined once because two routes issue it and the
 * Privacy Policy states its lifetime as fact ("expires one hour after it is
 * issued"). Duplicating the TTL would let sign-up and resend drift apart, and the
 * published document would then be wrong about one of them.
 */

export const CODE_TTL_MS = 60 * 60 * 1000;

/**
 * Six digits, never starting with a zero, so the length is always six.
 * crypto, not Math.random(): this code is the proof of email ownership, and V8's
 * Math.random is predictable from observed outputs.
 */
export const newVerifyCode = () => randomInt(100000, 1000000).toString();

export const codeExpiry = () => new Date(Date.now() + CODE_TTL_MS);

/**
 * A one-time ticket that signs in the browser that created the account, once the
 * email is verified, so a new user is not asked for the password they set a minute
 * ago. Bound to that browser by an httpOnly cookie: the code proves who owns the
 * email, not who chose the password, so verifying anywhere else still asks for it —
 * and /api/verify-code erases the ticket when the verifying request does not carry
 * it, so a browser left holding one (a shared computer, or a stranger who signed up
 * with someone else's address) can never use it after the real owner verifies.
 *
 * Issued only when an account is created, never when sign-up re-issues a code to a
 * pending one: that path does not check the password, so a ticket there would let
 * anyone who knew a pending email and username sign in as its owner the moment the
 * owner verified.
 */
export const SIGNUP_TICKET_COOKIE = 'anonify-signup';

export const newSignupTicket = () => randomBytes(32).toString('hex');

/** Only this hash is stored; the ticket itself exists only in the cookie. */
export const hashSignupTicket = (ticket: string) =>
  createHash('sha256').update(ticket).digest('hex');

const TICKET_IN_COOKIE = new RegExp(`(?:^|;\\s*)${SIGNUP_TICKET_COOKIE}=([0-9a-f]{64})(?:;|$)`);

/** The ticket from a Cookie header, or undefined. */
export const ticketFromCookies = (cookieHeader: string | null | undefined) =>
  cookieHeader?.match(TICKET_IN_COOKIE)?.[1];

/** A ticket kept through verification is redeemed by the verify page at once. */
export const TICKET_AFTER_VERIFY_MS = 5 * 60 * 1000;
