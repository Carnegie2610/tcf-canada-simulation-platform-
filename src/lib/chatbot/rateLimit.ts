import { createRateLimiter } from "@/lib/logging/rateLimit";
import { CHATBOT_RATE_LIMITS } from "./config";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

export type ChatRateLimitResult = { allowed: true } | { allowed: false; scope: "ip" | "user" };

/**
 * Per-IP and per-signed-in-user limits for POST /api/chatbot. Both must pass.
 *
 * Caveat (Vercel): kept in process memory like the error-report limiter
 * (src/lib/logging/rateLimit.ts) — each serverless instance counts separately,
 * so this brakes a single noisy client rather than enforcing a hard global cap.
 * The real cost guard is the small per-request token budget (see config.ts);
 * move to a shared store (Postgres counter / Upstash) if abuse shows up.
 */
export type ChatRateLimits = { [K in keyof typeof CHATBOT_RATE_LIMITS]: number };

export function createChatRateLimiter(limits: ChatRateLimits = CHATBOT_RATE_LIMITS) {
  const ipMinute = createRateLimiter({ limit: limits.perIpPerMinute, windowMs: MINUTE });
  const ipDay = createRateLimiter({ limit: limits.perIpPerDay, windowMs: DAY });
  const userMinute = createRateLimiter({ limit: limits.perUserPerMinute, windowMs: MINUTE });
  const userDay = createRateLimiter({ limit: limits.perUserPerDay, windowMs: DAY });

  return {
    check({ ip, userId, now = Date.now() }: { ip: string; userId: string | null; now?: number }): ChatRateLimitResult {
      // Check the minute window first so a burst doesn't burn the daily budget.
      if (!ipMinute.check(ip, now) || !ipDay.check(ip, now)) return { allowed: false, scope: "ip" };
      if (userId && (!userMinute.check(userId, now) || !userDay.check(userId, now))) {
        return { allowed: false, scope: "user" };
      }
      return { allowed: true };
    },
  };
}
