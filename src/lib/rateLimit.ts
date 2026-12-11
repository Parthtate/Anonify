import RateLimitModel from '@/model/RateLimit';

type Result = { ok: boolean; retryAfterSeconds: number };

/**
 * Fixed-window counter shared through MongoDB. In-memory counters cannot work on
 * Vercel: every serverless instance has its own memory, so limits would not hold.
 *
 * The window is baked into the document id, which makes each hit a single atomic
 * upsert with no read-modify-write race.
 */
export async function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
  /**
   * `consume: false` reports the budget without spending it, for endpoints that
   * must answer identically whether or not the target exists but should only
   * charge a real send. Peek-then-consume is not atomic, so concurrent requests
   * can overshoot the limit slightly.
   * ponytail: fixed window, racy by a few hits under concurrency. Move the
   * decision into the upsert if the overshoot ever matters.
   */
  options?: { consume?: boolean }
): Promise<Result> {
  const bucket = Math.floor(Date.now() / windowMs);
  const windowEnd = (bucket + 1) * windowMs;
  const retryAfterSeconds = Math.max(1, Math.ceil((windowEnd - Date.now()) / 1000));
  const id = `${key}:${bucket}`;

  try {
    if (options?.consume === false) {
      const doc = await RateLimitModel.findById(id, 'count');
      return { ok: (doc?.count ?? 0) < limit, retryAfterSeconds };
    }

    const doc = await RateLimitModel.findByIdAndUpdate(
      id,
      { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(windowEnd) } },
      { upsert: true, new: true }
    );
    return { ok: (doc?.count ?? 1) <= limit, retryAfterSeconds };
  } catch (error) {
    // A limiter outage must not take the app down with it.
    console.error('Rate limit check failed, allowing the request:', error);
    return { ok: true, retryAfterSeconds };
  }
}

/** Vercel overwrites x-forwarded-for at the edge; locally there is no proxy. */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return request.headers.get('x-real-ip')?.trim() || 'local';
}

/** Mongo stores the window number in the id, so a key matches as a prefix. */
const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Removes every bucket belonging to the given keys, across all their windows.
 *
 * Used when an account is deleted: buckets keyed by a username, an email address
 * or a user id hold personal data, and although each expires within the hour,
 * "deleted" should not mean "in about an hour". IP-keyed buckets are deliberately
 * left alone — an address is shared, so purging it would lift the flood limit for
 * whoever else is behind it.
 */
export async function purgeRateLimits(keys: string[]): Promise<number> {
  if (keys.length === 0) return 0;
  try {
    const pattern = `^(${keys.map(escapeRegex).join('|')}):\\d+$`;
    const result = await RateLimitModel.deleteMany({ _id: { $regex: pattern } });
    return result.deletedCount ?? 0;
  } catch (error) {
    // Never fails the caller: the account itself is already gone by this point,
    // and every bucket expires on its own regardless.
    console.error('Could not purge rate-limit buckets:', error);
    return 0;
  }
}

export function tooManyRequests(message: string, retryAfterSeconds: number) {
  return Response.json(
    { success: false, message },
    { status: 429, headers: { 'Retry-After': String(retryAfterSeconds) } }
  );
}
