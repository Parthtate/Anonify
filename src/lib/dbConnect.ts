import mongoose from 'mongoose';

/**
 * Cached across invocations, and across hot reloads in development.
 *
 * The promise itself is cached, not just a connected flag: several requests can
 * land on one cold serverless instance at the same time, and each would otherwise
 * start its own mongoose.connect() before the first had resolved.
 */
type Cache = { conn: typeof mongoose | null; promise: Promise<typeof mongoose> | null };

const globalForMongoose = globalThis as typeof globalThis & { _mongooseCache?: Cache };
const cache: Cache = (globalForMongoose._mongooseCache ??= { conn: null, promise: null });

async function dbConnect(): Promise<void> {
  if (cache.conn) return;

  if (!cache.promise) {
    const uri = process.env.MONGODB_URI;
    if (!uri) throw new Error('MONGODB_URI is not set');

    cache.promise = mongoose.connect(uri).catch((error) => {
      // Clear the failed attempt so the next request retries instead of awaiting
      // a promise that is already rejected forever.
      cache.promise = null;
      throw error;
    });
  }

  try {
    cache.conn = await cache.promise;
  } catch (error) {
    console.error('Database connection failed:', error);
    // Thrown so individual route handlers fail on their own rather than taking
    // the whole server down.
    throw new Error(`Database connection failed: ${error}`);
  }
}

export default dbConnect;
