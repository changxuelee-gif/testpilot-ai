import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, ok, badRequest, notFound, parseJson } from '@/lib/api/http';
import { requireAuth } from '@/lib/auth/context';
import { writeAudit } from '@/lib/audit';
import { DEFECT_SEVERITIES, DEFECT_STATUSES } from '@/lib/constants';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function loadDefect(defectId: string, teamId: string) {
  const defect = await prisma.defect.findFirst({
    where: { id: defectId, project: { teamId } },
    include: {
      project: { select: { id: true, name: true, key: true, teamId: true } },
      assignee: { select: { id: true, name: true, email: true } },
      creator: { select: { id: true, name: true, email: true } },
      result: {
        select: {
          id: true,
          status: true,
          category: true,
          errorMessage: true,
          taskId: true,
          task: { select: { id: true, name: true } },
          testCase: { select: { id: true, title: true, priority: true } },
        },
      },
      comments: {
        orderBy: { createdAt: 'asc' },
        include: { author: { select: { id: true, name: true, email: true } } },
      },
    },
  });
  if (!defect) throw notFound('缺陷不存在或不属于当前团队');
  return defect;
}

function mapDefect(defect: Awaited<ReturnType<typeof loadDefect>>) {
  return {
    id: defect.id,
    projectId: defect.projectId,
    resultId: defect.resultId,
    title: defect.title,
    description: defect.description,
    reproSteps: defect.reproSteps,
    expectedResult: defect.expectedResult,
    actualResult: defect.actualResult,
    environment: defect.environment,
    severity: defect.severity,
    status: defect.status,
    assigneeId: defect.assigneeId,
    externalKey: defect.externalKey,
    externalUrl: defect.externalUrl,
    externalSystem: defect.externalSystem,
    syncError: defect.syncError,
    attachments: parseJson<Array<Record<string, unknown>>>(defect.attachmentsJson, []),
    project: { id: defect.project.id, name: defect.project.name, key: defect.project.key },
    assignee: defect.assignee,
    creator: defect.creator,
    result: defect.result,
    comments: defect.comments.map((comment) => ({
      id: comment.id,
      body: comment.body,
      author: comment.author,
      createdAt: comment.createdAt.toISOString(),
    })),
    createdAt: defect.createdAt.toISOString(),
    updatedAt: defect.updatedAt.toISOString(),
  };
}

export async function GET(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const auth = await requireAuth(request);
    const defect = await loadDefect(params.id, auth.teamId);
    return ok(mapDefect(defect));
  });
}

const patchSchema = z.object({
  title: z.string().trim().min(4).max(160).optional(),
  description: z.string().trim().max(5000).optional(),
  reproSteps: z.string().trim().max(5000).optional(),
  expectedResult: z.string().trim().max(2000).optional(),
  actualResult: z.string().trim().max(2000).optional(),
  environment: z.string().trim().max(240).optional(),
  severity: z.enum(DEFECT_SEVERITIES).optional(),
  status: z.enum(DEFECT_STATUSES).optional(),
  assigneeId: z.string().nullable().optional(),
});

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const auth = await requireAuth(request, { permission: 'defect.write' });
    const defect = await loadDefect(params.id, auth.teamId);
    const body = patchSchema.parse(await request.json());

    if (body.assigneeId) {
      const member = await prisma.membership.findUnique({
        where: { teamId_userId: { teamId: auth.teamId, userId: body.assigneeId } },
      });
      if (!member) throw badRequest('指派对象不是当前团队成员');
    }

    const data: Record<string, unknown> = { ...body };
    if (body.assigneeId === null) data.assigneeId = null;
    const updated = await prisma.defect.update({ where: { id: defect.id }, data });

    const changes: Record<string, { from: unknown; to: unknown }> = {};
    if (body.status !== undefined && body.status !== defect.status) changes.status = { from: defect.status, to: body.status };
    if (body.assigneeId !== undefined && body.assigneeId !== defect.assigneeId) changes.assigneeId = { from: defect.assigneeId, to: body.assigneeId };
    if (body.severity !== undefined && body.severity !== defect.severity) changes.severity = { from: defect.severity, to: body.severity };
    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: 'defect.updated',
      target: `defect:${defect.id}`,
      metadata: { changes, title: updated.title },
    });

    if (body.assigneeId !== undefined && body.assigneeId !== defect.assigneeId) {
      void import('@/lib/integrations/notify')
        .then(({ notifyProjectEvent }) =>
          notifyProjectEvent(defect.projectId, 'defect.assigned', {
            defectId: defect.id,
            title: updated.title,
            assigneeId: body.assigneeId ?? '未指派',
          }),
        )
        .catch((error) => console.error('[notify] defect.assigned failed', error));
    }

    return ok({
      id: updated.id,
      title: updated.title,
      status: updated.status,
      severity: updated.severity,
      assigneeId: updated.assigneeId,
      updatedAt: updated.updatedAt.toISOString(),
      changes,
    });
  });
}
