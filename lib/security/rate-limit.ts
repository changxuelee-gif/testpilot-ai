import { getRedis } from '@/lib/redis';

interface Bucket {
  count: number;
  resetAt: number;
}

const globalStore = globalThis as unknown as { __testpilotRateLimit?: Map<string, Bucket> };

function store(): Map<string, Bucket> {
  if (!globalStore.__testpilotRateLimit) globalStore.__testpilotRateLimit = new Map();
  return globalStore.__testpilotRateLimit;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/** 进程内滑动窗口限流（Redis 不可用时的回退实现） */
function memoryCheck(key: string, limit: number, windowMs: number): RateLimitResult {
  const buckets = store();
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: limit - 1, retryAfterSeconds: 0 };
  }
  if (bucket.count >= limit) {
    return { allowed: false, remaining: 0, retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) };
  }
  bucket.count += 1;
  return { allowed: true, remaining: limit - bucket.count, retryAfterSeconds: 0 };
}

function redisKey(key: string) {
  return `tp:rl:${key}`;
}

/**
 * 限流：配置 REDIS_URL 时优先使用 Redis 固定窗口计数（支持多实例部署），
 * Redis 不可用或无配置时自动回退进程内滑动窗口。
 */
export async function checkRateLimit(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
  const redis = getRedis();
  if (redis) {
    try {
      if (redis.status === 'wait') {
        await Promise.race([
          redis.connect().catch(() => undefined),
          new Promise((resolve) => setTimeout(resolve, 500)),
        ]);
      }
      const rk = redisKey(key);
      const count = await Promise.race([
        redis.incr(rk),
        new Promise<number>((_, reject) => setTimeout(() => reject(new Error('timeout')), 800)),
      ]);
      if (count === 1) {
        await redis.pexpire(rk, windowMs).catch(() => undefined);
      }
      if (count > limit) {
        const ttl = await redis.pttl(rk).catch(() => -1);
        return { allowed: false, remaining: 0, retryAfterSeconds: Math.max(1, Math.ceil((ttl > 0 ? ttl : windowMs) / 1000)) };
      }
      return { allowed: true, remaining: Math.max(0, limit - count), retryAfterSeconds: 0 };
    } catch {
      // 回退内存限流
    }
  }
  return memoryCheck(key, limit, windowMs);
}

export async function resetRateLimit(key?: string) {
  if (key) {
    store().delete(key);
    const redis = getRedis();
    if (redis) {
      await redis.del(redisKey(key)).catch(() => undefined);
    }
  } else {
    store().clear();
  }
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return request.headers.get('x-real-ip') || 'local';
}
