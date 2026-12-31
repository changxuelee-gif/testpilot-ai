import { prisma } from '@/lib/db/prisma';
import { handle, ok, badRequest, notFound, parseJson } from '@/lib/api/http';
import { requireAuth, getProjectForTeam } from '@/lib/auth/context';
import { writeAudit } from '@/lib/audit';
import { caseInputSchema } from '@/lib/case-input';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function loadCase(caseId: string, teamId: string) {
  const item = await prisma.testCase.findFirst({
    where: { id: caseId, project: { teamId } },
    include: {
      application: { select: { id: true, name: true, platform: true } },
      project: { select: { id: true, name: true, key: true, teamId: true } },
    },
  });
  if (!item) throw notFound('用例不存在或不属于当前团队');
  return item;
}

export async function GET(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const auth = await requireAuth(request);
    const item = await loadCase(params.id, auth.teamId);
    const recentResults = await prisma.testResult.findMany({
      where: { caseId: item.id },
      orderBy: { createdAt: 'desc' },
      take: 5,
      include: { task: { select: { id: true, name: true, status: true } } },
    });
    return ok({
      id: item.id,
      title: item.title,
      module: item.module,
      priority: item.priority,
      type: item.type,
      source: item.source,
      steps: parseJson<unknown[]>(item.stepsJson, []),
      expectedResult: item.expectedResult,
      tags: parseJson<string[]>(item.tagsJson, []),
      status: item.status,
      version: item.version,
      application: item.application,
      applicationId: item.applicationId,
      project: { id: item.project.id, name: item.project.name, key: item.project.key },
      recentResults: recentResults.map((result) => ({
        id: result.id,
        status: result.status,
        category: result.category,
        score: result.score,
        createdAt: result.createdAt.toISOString(),
        task: result.task,
      })),
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
    });
  });
}

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const auth = await requireAuth(request, { permission: 'asset.write' });
    const item = await loadCase(params.id, auth.teamId);
    const body = caseInputSchema.partial().parse(await request.json());

    if (body.applicationId !== undefined && body.applicationId !== null) {
      const app = await prisma.application.findFirst({ where: { id: body.applicationId, projectId: item.projectId } });
      if (!app) throw badRequest('所选应用不属于该项目');
    }

    const updated = await prisma.testCase.update({
      where: { id: item.id },
      data: {
        ...(body.applicationId !== undefined ? { applicationId: body.applicationId } : {}),
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.module !== undefined ? { module: body.module } : {}),
        ...(body.priority !== undefined ? { priority: body.priority } : {}),
        ...(body.type !== undefined ? { type: body.type } : {}),
        ...(body.source !== undefined ? { source: body.source } : {}),
        ...(body.steps !== undefined ? { stepsJson: JSON.stringify(body.steps) } : {}),
        ...(body.expectedResult !== undefined ? { expectedResult: body.expectedResult } : {}),
        ...(body.tags !== undefined ? { tagsJson: JSON.stringify(body.tags) } : {}),
        ...(body.status !== undefined ? { status: body.status } : {}),
        version: item.version + 1,
      },
      include: { application: { select: { id: true, name: true, platform: true } } },
    });
    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: 'case.updated',
      target: `case:${item.id}`,
      metadata: { fields: Object.keys(body), version: updated.version },
    });
    return ok({
      id: updated.id,
      title: updated.title,
      module: updated.module,
      priority: updated.priority,
      type: updated.type,
      source: updated.source,
      steps: parseJson<unknown[]>(updated.stepsJson, []),
      expectedResult: updated.expectedResult,
      tags: parseJson<string[]>(updated.tagsJson, []),
      status: updated.status,
      version: updated.version,
      application: updated.application,
      applicationId: updated.applicationId,
      updatedAt: updated.updatedAt.toISOString(),
    });
  });
}

export async function DELETE(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const auth = await requireAuth(request, { permission: 'asset.delete' });
    const item = await loadCase(params.id, auth.teamId);
    await prisma.testCase.delete({ where: { id: item.id } });
    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: 'case.deleted',
      target: `case:${item.id}`,
      metadata: { title: item.title, projectId: item.projectId },
    });
    return ok({ deleted: true, id: item.id });
  });
}
