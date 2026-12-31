import { prisma } from '@/lib/db/prisma';
import { handle, ok, badRequest, notFound } from '@/lib/api/http';
import { requireAuth } from '@/lib/auth/context';
import { writeAudit } from '@/lib/audit';
import { enqueueTask } from '@/lib/executors/queue';
import type { TestType } from '@/lib/constants';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const auth = await requireAuth(request, { permission: 'task.write' });
    const source = await prisma.testTask.findFirst({ where: { id: params.id, project: { teamId: auth.teamId } } });
    if (!source) throw notFound('测试任务不存在或不属于当前团队');
    if (!source.applicationId) throw badRequest('原任务未关联应用，无法重跑');

    const failedResults = await prisma.testResult.findMany({
      where: { taskId: source.id, status: 'FAILED', caseId: { not: null } },
      select: { caseId: true, category: true },
    });
    if (!failedResults.length) throw badRequest('该任务没有失败用例，无需重跑失败用例');

    const caseIds = Array.from(new Set(failedResults.map((item) => item.caseId).filter((id): id is string => Boolean(id))));
    if (!caseIds.length) throw badRequest('失败结果未关联用例，无法重跑');
    const categories = Array.from(new Set(failedResults.map((item) => item.category))) as TestType[];

    const rerun = await prisma.testTask.create({
      data: {
        projectId: source.projectId,
        applicationId: source.applicationId,
        creatorId: auth.user.id,
        name: `${source.name.slice(0, 96)}（失败用例重跑）`,
        typesJson: JSON.stringify(categories),
        caseIdsJson: JSON.stringify(caseIds),
        executionMode: source.executionMode,
        status: 'QUEUED',
        progress: 0,
        environment: source.environment,
        browser: source.browser,
      },
    });
    enqueueTask(rerun.id, 120);
    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: 'task.failed_rerun',
      target: `task:${rerun.id}`,
      metadata: { sourceTaskId: source.id, caseIds, categories },
    });
    return ok({ id: rerun.id, name: rerun.name, status: rerun.status, caseIds, categories, queued: true }, 201);
  });
}
