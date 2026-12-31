import { prisma } from '@/lib/db/prisma';
import { handle, ok, badRequest, notFound } from '@/lib/api/http';
import { requireAuth } from '@/lib/auth/context';
import { writeAudit } from '@/lib/audit';
import { enqueueTask } from '@/lib/executors/queue';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const auth = await requireAuth(request, { permission: 'task.write' });
    const task = await prisma.testTask.findFirst({ where: { id: params.id, project: { teamId: auth.teamId } } });
    if (!task) throw notFound('测试任务不存在或不属于当前团队');
    if (task.status === 'RUNNING') throw badRequest('任务正在运行中，请等待完成或先取消');
    if (task.status === 'QUEUED') throw badRequest('任务已在队列中等待执行');

    const wasExecuted = task.status === 'COMPLETED' || task.status === 'FAILED';
    const updated = await prisma.testTask.update({
      where: { id: task.id },
      data: {
        status: 'QUEUED',
        progress: 0,
        startedAt: null,
        finishedAt: null,
        summaryJson: null,
      },
    });
    enqueueTask(updated.id, 120);
    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: wasExecuted ? 'task.rerun' : 'task.started',
      target: `task:${task.id}`,
      metadata: { previousStatus: task.status, name: task.name },
    });
    return ok({ id: updated.id, status: updated.status, progress: 0 });
  });
}
