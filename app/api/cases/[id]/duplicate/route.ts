import { prisma } from '@/lib/db/prisma';
import { handle, ok, notFound } from '@/lib/api/http';
import { requireAuth } from '@/lib/auth/context';
import { writeAudit } from '@/lib/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const auth = await requireAuth(request, { permission: 'asset.write' });
    const source = await prisma.testCase.findFirst({ where: { id: params.id, project: { teamId: auth.teamId } } });
    if (!source) throw notFound('用例不存在或不属于当前团队');

    const copy = await prisma.testCase.create({
      data: {
        projectId: source.projectId,
        applicationId: source.applicationId,
        title: `${source.title.slice(0, 112)}（副本）`,
        module: source.module,
        priority: source.priority,
        type: source.type,
        source: source.source,
        stepsJson: source.stepsJson,
        expectedResult: source.expectedResult,
        tagsJson: source.tagsJson,
        status: source.status,
      },
    });
    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: 'case.duplicated',
      target: `case:${copy.id}`,
      metadata: { sourceId: source.id, title: copy.title },
    });
    return ok({ id: copy.id, title: copy.title, projectId: copy.projectId }, 201);
  });
}
