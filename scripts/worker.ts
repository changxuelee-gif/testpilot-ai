/**
 * 独立任务 Worker：消费 BullMQ 中的测试任务并调用 executeTask。
 * 启动：REDIS_URL=redis://... DATABASE_URL=mysql://... npm run worker
 */
import { Worker } from 'bullmq';
import { getEnv } from '../lib/config';
import { getRedis } from '../lib/redis';
import { getCategorySettings } from '../lib/settings';
import { executeTask } from '../lib/executors/runner';
import { TASK_QUEUE_NAME } from '../lib/executors/queue';
import { logger } from '../lib/logger';

async function main() {
  const env = getEnv();
  if (!env.REDIS_URL) {
    logger.error('REDIS_URL 未配置，Worker 无法启动；请配置 Redis 后再运行');
    process.exit(1);
  }
  let concurrency = 2;
  try {
    const ops = await getCategorySettings('ops');
    concurrency = Math.max(1, Math.min(20, ops.queueConcurrency || 2));
  } catch {
    concurrency = 2;
  }
  const connection = getRedis();
  if (!connection) {
    logger.error('无法创建 Redis 连接');
    process.exit(1);
  }
  const worker = new Worker(
    TASK_QUEUE_NAME,
    async (job) => {
      const taskId = String((job.data as { taskId?: string })?.taskId || '');
      if (!taskId) throw new Error('任务 ID 为空');
      logger.info('worker picked task', { taskId, jobId: job.id });
      await executeTask(taskId);
      return { taskId, done: true };
    },
    { connection, concurrency },
  );

  worker.on('completed', (job) => logger.info('worker completed task', { jobId: job.id }));
  worker.on('failed', (job, error) => logger.error('worker task failed', { jobId: job?.id, error: error.message }));

  const shutdown = async () => {
    logger.info('worker shutting down');
    await worker.close().catch(() => undefined);
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  logger.info('worker started', { queue: TASK_QUEUE_NAME, concurrency });
}

main().catch((error) => {
  logger.error('worker fatal error', { error: String(error) });
  process.exit(1);
});
