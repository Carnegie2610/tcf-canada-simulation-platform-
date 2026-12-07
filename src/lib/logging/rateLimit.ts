/**
 * Minimal fixed-window rate limiter kept in process memory.
 *
 * Caveat (Vercel): each serverless instance has its own memory and instances
 * are recycled, so this is a best-effort brake against a single noisy client,
 * not a hard global limit. Good enough for an error-report endpoint; move to a
 * shared store (e.g. a Postgres counter or Upstash) if abuse ever shows up.
 */
export function createRateLimiter({ limit, windowMs }: { limit: number; windowMs: number }) {
  const hits = new Map<string, { count: number; windowStart: number }>();
  const MAX_KEYS = 5_000;

  return {
    /** Returns true if the call is allowed, false if the key is over the limit. */
    check(key: string, now: number = Date.now()): boolean {
      const entry = hits.get(key);
      if (!entry || now - entry.windowStart >= windowMs) {
        if (hits.size >= MAX_KEYS) {
          for (const [k, v] of hits) {
            if (now - v.windowStart >= windowMs) hits.delete(k);
          }
          // still full of live windows: drop the oldest entry to bound memory
          if (hits.size >= MAX_KEYS) {
            const oldest = hits.keys().next().value;
            if (oldest !== undefined) hits.delete(oldest);
          }
        }
        hits.set(key, { count: 1, windowStart: now });
        return true;
      }
      if (entry.count >= limit) return false;
      entry.count += 1;
      return true;
    },
    size(): number {
      return hits.size;
    },
  };
}

/** Best-effort client IP from proxy headers (Vercel sets x-forwarded-for). */
export function clientIpFromHeaders(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return headers.get("x-real-ip")?.trim() || "unknown";
}
