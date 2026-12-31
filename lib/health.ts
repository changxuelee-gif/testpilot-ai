import { prisma } from '@/lib/db/prisma';
import { pingRedis } from '@/lib/redis';
import { queueSnapshot } from '@/lib/executors/queue';
import { getCategorySettings } from '@/lib/settings';
import { isRealEmailConfigured } from '@/lib/email/service';
import { getEnv } from '@/lib/config';

export async function getSystemHealth() {
  const startedAt = Date.now();
  let dbOk = false;
  let dbError: string | undefined;
  try {
    await prisma.$queryRaw`SELECT 1`;
    dbOk = true;
  } catch (error) {
    dbError = error instanceof Error ? error.message : String(error);
  }
  const dbLatencyMs = Date.now() - startedAt;
  const redis = await pingRedis();
  const [email, ai] = await Promise.all([
    getCategorySettings('email').catch(() => null),
    getCategorySettings('ai').catch(() => null),
  ]);
  return {
    status: dbOk ? 'ok' : 'degraded',
    timestamp: new Date().toISOString(),
    env: getEnv().NODE_ENV,
    appUrl: getEnv().APP_URL,
    db: { ok: dbOk, latencyMs: dbLatencyMs, error: dbError },
    redis,
    queue: queueSnapshot(),
    email: {
      enabled: Boolean(email?.enabled),
      provider: email?.provider || 'log',
      realConfigured: await isRealEmailConfigured().catch(() => false),
    },
    ai: {
      enabled: Boolean(ai?.enabled),
      model: ai?.model || null,
      configured: Boolean(ai?.apiKey || getEnv().OPENAI_API_KEY),
    },
  };
}
