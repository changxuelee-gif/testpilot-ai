import IORedis, { type Redis } from 'ioredis';
import { getEnv } from '@/lib/config';

const globalRedis = globalThis as unknown as { __testpilotRedis?: Redis | null };

export function isRedisConfigured(): boolean {
  return Boolean(getEnv().REDIS_URL);
}

export function getRedis(): Redis | null {
  const url = getEnv().REDIS_URL;
  if (!url) return null;
  if (!globalRedis.__testpilotRedis) {
    const client = new IORedis(url, {
      maxRetriesPerRequest: null,
      lazyConnect: true,
      connectTimeout: 3000,
      enableOfflineQueue: false,
    });
    client.on('error', () => {
      // 连接错误由调用方按需降级处理，避免未捕获异常
    });
    globalRedis.__testpilotRedis = client;
  }
  return globalRedis.__testpilotRedis;
}

export interface RedisHealth {
  configured: boolean;
  ok: boolean;
  latencyMs: number | null;
  error?: string;
}

export async function pingRedis(timeoutMs = 2000): Promise<RedisHealth> {
  if (!isRedisConfigured()) return { configured: false, ok: false, latencyMs: null };
  const client = getRedis();
  if (!client) return { configured: false, ok: false, latencyMs: null };
  const started = Date.now();
  try {
    if (client.status === 'wait') {
      await Promise.race([
        client.connect().catch(() => undefined),
        new Promise((resolve) => setTimeout(resolve, timeoutMs)),
      ]);
    }
    const pong = await Promise.race([
      client.ping(),
      new Promise<string>((_, reject) => setTimeout(() => reject(new Error('Redis 连接超时')), timeoutMs)),
    ]);
    return { configured: true, ok: pong === 'PONG', latencyMs: Date.now() - started };
  } catch (error) {
    return { configured: true, ok: false, latencyMs: null, error: error instanceof Error ? error.message : '未知错误' };
  }
}
