interface BucketEntry {
  timestamps: number[];
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
  limit: number;
}

const DEFAULT_WINDOW_MS = 60_000;
const DEFAULT_MAX_REQUESTS = 20;
const MAX_BUCKETS = 5_000;

const globalStore = globalThis as typeof globalThis & {
  __sahabatPpaRateLimit?: Map<string, BucketEntry>;
};

function getStore(): Map<string, BucketEntry> {
  if (!globalStore.__sahabatPpaRateLimit) {
    globalStore.__sahabatPpaRateLimit = new Map<string, BucketEntry>();
  }
  return globalStore.__sahabatPpaRateLimit;
}

export function getClientIp(headers: Headers): string {
  const forwardedFor = headers.get("x-forwarded-for");
  if (forwardedFor) {
    const first = forwardedFor.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "127.0.0.1";
}

export function checkRateLimit(
  key: string,
  options?: { maxRequests?: number; windowMs?: number },
): RateLimitResult {
  const windowMs =
    options?.windowMs ??
    (Number(process.env.RATE_LIMIT_WINDOW_MS) || DEFAULT_WINDOW_MS);
  const limit =
    options?.maxRequests ??
    (Number(process.env.RATE_LIMIT_MAX_REQUESTS) || DEFAULT_MAX_REQUESTS);

  const now = Date.now();
  const cutoff = now - windowMs;
  const store = getStore();

  // Opportunistic cleanup to prevent unbounded memory growth
  if (store.size > MAX_BUCKETS) {
    for (const [bucketKey, entry] of store.entries()) {
      const active = entry.timestamps.filter((t) => t > cutoff);
      if (active.length === 0) {
        store.delete(bucketKey);
      } else {
        entry.timestamps = active;
      }
    }
  }

  const existing = store.get(key) ?? { timestamps: [] };
  const activeTimestamps = existing.timestamps.filter((t) => t > cutoff);

  if (activeTimestamps.length >= limit) {
    const oldest = activeTimestamps[0] ?? now;
    store.set(key, { timestamps: activeTimestamps });
    return {
      allowed: false,
      remaining: 0,
      resetAt: oldest + windowMs,
      limit,
    };
  }

  activeTimestamps.push(now);
  store.set(key, { timestamps: activeTimestamps });

  return {
    allowed: true,
    remaining: Math.max(0, limit - activeTimestamps.length),
    resetAt: now + windowMs,
    limit,
  };
}
