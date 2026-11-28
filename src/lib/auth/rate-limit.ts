import { createHash } from "node:crypto";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { ApiError } from "./http";

const WINDOW = "15 m";
const IP_LIMIT = 20;
const EMAIL_LIMIT = 5;

let limiters: { ip: Ratelimit; email: Ratelimit } | undefined;
let warnedMissingConfig = false;

function getLimiters() {
  if (limiters) {
    return limiters;
  }
  if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) {
    // Fail closed in production (including Vercel previews) so a missing config cannot silently disable the limit.
    if (process.env.NODE_ENV === "production") {
      throw new Error("環境変数 UPSTASH_REDIS_REST_URL と UPSTASH_REDIS_REST_TOKEN を設定してください。");
    }
    if (!warnedMissingConfig) {
      warnedMissingConfig = true;
      console.warn("Auth rate limiting is disabled because Upstash Redis is not configured.");
    }
    return undefined;
  }

  const redis = Redis.fromEnv();
  limiters = {
    ip: new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(IP_LIMIT, WINDOW),
      prefix: "rl:auth:ip",
    }),
    email: new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(EMAIL_LIMIT, WINDOW),
      prefix: "rl:auth:email",
    }),
  };
  return limiters;
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
}

// Emails are hashed so that plaintext addresses are not stored as Redis keys.
function hashEmail(email: string): string {
  return createHash("sha256").update(email).digest("hex");
}

// Counts every attempt (successful or not) so that a correct password does not reset the budget.
export async function enforceAuthRateLimit(request: Request, email?: string): Promise<void> {
  const configured = getLimiters();
  if (!configured) {
    return;
  }

  const checks = [configured.ip.limit(getClientIp(request))];
  if (email) {
    checks.push(configured.email.limit(hashEmail(email)));
  }

  const results = await Promise.all(checks);
  if (results.some((result) => !result.success)) {
    throw new ApiError(429, "RATE_LIMITED", "試行回数が上限に達しました。しばらく待ってから再度お試しください。");
  }
}
