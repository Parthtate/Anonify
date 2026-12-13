/**
 * Rate-limit key construction, kept free of any database import so it can be unit
 * tested. The failure mode this guards against is silent: a mis-escaped address
 * produces a pattern that matches nothing, the purge removes nothing, and the
 * caller still sees a success.
 */

/** Mongo stores the window number in the id, so a key matches as a prefix. */
export const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Matches `<key>:<window>` for any of the given keys, and nothing else. */
export function bucketPattern(keys: string[]): string {
  return `^(${keys.map(escapeRegex).join('|')}):\\d+$`;
}

/**
 * Every rate-limit key that identifies one account, with the route that writes it.
 * Deliberately excludes every ip-keyed bucket — any key with an `:ip:` segment — so
 * the list does not have to be revised each time one is added: an address is shared,
 * and clearing it would lift the flood limit for whoever else is behind it.
 *
 * Casing matters and differs by caller — sign-in lowercases the identifier before
 * keying, while verify-code and send-message use the username verbatim.
 */
export function accountRateLimitKeys(account: {
  username: string;
  email: string;
  userId: string;
}): string[] {
  const { username, email, userId } = account;
  return [
    `signin:${email.toLowerCase()}`, // options.ts, either identifier
    `signin:${username.toLowerCase()}`, // options.ts
    `signup:email:${email}`, // sign-up/route.ts
    `forgot:email:${email}`, // forgot-password/route.ts
    `verify:${username}`, // verify-code/route.ts, verbatim
    `resend:user:${username}`, // resend-code/route.ts, verbatim
    `send:to:${username}`, // send-message/route.ts, verbatim
    `report:${userId}`, // report-message/route.ts
    `deleteaccount:${userId}`, // delete-account/route.ts
    `changepw:${userId}`, // change-password/route.ts
  ];
}
