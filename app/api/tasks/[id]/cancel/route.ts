import { prisma } from '@/lib/db/prisma';
import { handle, ok, badRequest, notFound } from '@/lib/api/http';
import { requireAuth } from '@/lib/auth/context';
import { writeAudit } from '@/lib/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const auth = await requireAuth(request, { permission: 'task.write' });
    const task = await prisma.testTask.findFirst({ where: { id: params.id, project: { teamId: auth.teamId } } });
    if (!task) throw notFound('测试任务不存在或不属于当前团队');
    if (task.status === 'COMPLETED') throw badRequest('已完成的任务不能取消，可执行重跑');
    if (task.status === 'CANCELLED') throw badRequest('任务已经取消');
    if (!['DRAFT', 'QUEUED', 'RUNNING', 'FAILED'].includes(task.status)) throw badRequest('当前状态不支持取消');

    const updated = await prisma.testTask.update({
      where: { id: task.id },
      data: {
        status: 'CANCELLED',
        finishedAt: new Date(),
        summaryJson: JSON.stringify({ cancelled: true, reason: '用户手动取消任务' }),
      },
    });
    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: 'task.cancelled',
      target: `task:${task.id}`,
      metadata: { previousStatus: task.status, name: task.name },
    });
    return ok({ id: updated.id, status: updated.status, finishedAt: updated.finishedAt?.toISOString() ?? null });
  });
}
