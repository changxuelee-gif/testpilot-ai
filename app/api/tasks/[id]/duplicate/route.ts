import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, ok, notFound } from '@/lib/api/http';
import { requireAuth } from '@/lib/auth/context';
import { writeAudit } from '@/lib/audit';
import { enqueueTask } from '@/lib/executors/queue';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const schema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  startNow: z.boolean().optional().default(false),
});

export async function POST(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const auth = await requireAuth(request, { permission: 'task.write' });
    const source = await prisma.testTask.findFirst({ where: { id: params.id, project: { teamId: auth.teamId } } });
    if (!source) throw notFound('测试任务不存在或不属于当前团队');
    const raw = await request.json().catch(() => ({}));
    const body = schema.parse(raw);

    const copy = await prisma.testTask.create({
      data: {
        projectId: source.projectId,
        applicationId: source.applicationId,
        creatorId: auth.user.id,
        name: body.name?.trim() || `${source.name.slice(0, 106)}（副本）`,
        typesJson: source.typesJson,
        caseIdsJson: source.caseIdsJson,
        executionMode: source.executionMode,
        status: body.startNow ? 'QUEUED' : 'DRAFT',
        progress: 0,
        environment: source.environment,
        browser: source.browser,
      },
    });
    if (body.startNow) enqueueTask(copy.id, 120);
    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: 'task.duplicated',
      target: `task:${copy.id}`,
      metadata: { sourceTaskId: source.id, startNow: body.startNow, name: copy.name },
    });
    return ok({ id: copy.id, name: copy.name, status: copy.status, queued: body.startNow }, 201);
  });
}
