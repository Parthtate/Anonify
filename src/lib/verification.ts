import { randomInt } from 'crypto';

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
