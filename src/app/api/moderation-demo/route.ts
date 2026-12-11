import { containsSlur, isOffensive, offensiveProbability } from '@/lib/moderate.ts';
import { clientIp, rateLimit, tooManyRequests } from '@/lib/rateLimit';

// Public, read-only demo for the landing page: scores text without touching the database.
const MAX_LENGTH = 300;
// The one public endpoint that spends CPU on arbitrary text. The classifier runs
// in-process, so an uncapped flood here competes with real sends for the same
// serverless instance. Keyed by address, like the other anonymous limits.
const PER_IP = { limit: 60, windowMs: 5 * 60 * 1000 };

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ message: 'Invalid request' }, { status: 400 });
  }

  const { text } = (body ?? {}) as { text?: unknown };
  if (typeof text !== 'string') {
    return Response.json({ message: 'Invalid request' }, { status: 400 });
  }

  const quota = await rateLimit(`demo:ip:${clientIp(request)}`, PER_IP.limit, PER_IP.windowMs);
  if (!quota.ok) {
    return tooManyRequests(
      'Too many demo checks. Please wait a few minutes.',
      quota.retryAfterSeconds
    );
  }

  const sample = text.slice(0, MAX_LENGTH);
  // The blocklist runs ahead of the model, so a note can be blocked on a low score.
  // Saying which one fired keeps the landing-page demo honest.
  return Response.json({
    blocked: isOffensive(sample),
    reason: containsSlur(sample) ? 'term' : 'score',
    score: Math.round(offensiveProbability(sample) * 100),
  });
}
