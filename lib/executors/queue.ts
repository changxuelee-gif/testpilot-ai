import { Queue } from 'bullmq';
import { executeTask } from '@/lib/executors/runner';
import { getEnv } from '@/lib/config';
import { getRedis } from '@/lib/redis';
import { logger } from '@/lib/logger';

export const TASK_QUEUE_NAME = 'testpilot-tasks';

interface QueueState {
  pending: string[];
  active: Set<string>;
  running: boolean;
}

const globalQueue = globalThis as unknown as {
  __testpilotQueue?: QueueState;
  __testpilotBullQueue?: Queue;
};

function state(): QueueState {
  if (!globalQueue.__testpilotQueue) {
    globalQueue.__testpilotQueue = { pending: [], active: new Set(), running: false };
  }
  return globalQueue.__testpilotQueue;
}

async function drain() {
  const queue = state();
  if (queue.running) return;
  queue.running = true;
  try {
    while (queue.pending.length) {
      const next = queue.pending.shift();
      if (!next) continue;
      queue.active.add(next);
      try {
        await executeTask(next);
      } catch (error) {
        logger.error('in-process task execution error', { taskId: next, error: String(error) });
      } finally {
        queue.active.delete(next);
      }
    }
  } finally {
    queue.running = false;
  }
}

function enqueueLocal(taskId: string, delayMs: number) {
  const queue = state();
  if (queue.active.has(taskId) || queue.pending.includes(taskId)) return;
  queue.pending.push(taskId);
  setTimeout(() => {
    void drain();
  }, delayMs);
}

function getBullQueue(): Queue | null {
  if (!getEnv().REDIS_URL) return null;
  if (!globalQueue.__testpilotBullQueue) {
    const connection = getRedis();
    if (!connection) return null;
    globalQueue.__testpilotBullQueue = new Queue(TASK_QUEUE_NAME, { connection });
  }
  return globalQueue.__testpilotBullQueue;
}

export function queueMode(): 'redis' | 'in-process' {
  return getEnv().REDIS_URL ? 'redis' : 'in-process';
}

/**
 * 任务入队：配置 REDIS_URL 时投递到 BullMQ（由 scripts/worker.ts 独立消费，多实例可水平扩展）；
 * 未配置或 Redis 投递失败时自动回退到进程内队列，保证本地开发与测试可运行。
 */
export function enqueueTask(taskId: string, delayMs = 350): 'redis' | 'in-process' {
  const queue = getBullQueue();
  if (queue) {
    void queue
      .add(
        'execute-task',
        { taskId },
        {
          delay: Math.max(0, delayMs),
          jobId: `task-${taskId}-${Date.now()}`,
          attempts: 1,
          removeOnComplete: { count: 500, age: 24 * 3600 },
          removeOnFail: { count: 500, age: 7 * 24 * 3600 },
        },
      )
      .catch((error) => {
        logger.warn('BullMQ enqueue failed, falling back to in-process queue', { taskId, error: String(error) });
        enqueueLocal(taskId, delayMs);
      });
    return 'redis';
  }
  enqueueLocal(taskId, delayMs);
  return 'in-process';
}

export function queueSnapshot() {
  const queue = state();
  return {
    mode: queueMode(),
    pending: [...queue.pending],
    active: [...queue.active],
    running: queue.running,
  };
}
