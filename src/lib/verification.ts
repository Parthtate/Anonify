/**
 * The sign-up verification code, defined once because two routes issue it and the
 * Privacy Policy states its lifetime as fact ("expires one hour after it is
 * issued"). Duplicating the TTL would let sign-up and resend drift apart, and the
 * published document would then be wrong about one of them.
 */

export const CODE_TTL_MS = 60 * 60 * 1000;

/** Six digits, never starting with a zero, so the length is always six. */
export const newVerifyCode = () => Math.floor(100000 + Math.random() * 900000).toString();

export const codeExpiry = () => new Date(Date.now() + CODE_TTL_MS);
