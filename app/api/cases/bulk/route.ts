import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, ok, badRequest } from '@/lib/api/http';
import { requireAuth, getProjectForTeam } from '@/lib/auth/context';
import { writeAudit } from '@/lib/audit';
import { caseInputSchema } from '@/lib/case-input';
import { assertQuota } from '@/lib/billing/quota';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const bulkSchema = z.object({
  projectId: z.string().min(1),
  applicationId: z.string().nullable().optional(),
  defaultSource: z.enum(['AI', 'MANUAL', 'IMPORTED']).default('AI'),
  cases: z.array(z.record(z.unknown())).min(1, '至少提交 1 条用例').max(60, '单次最多保存 60 条用例'),
});

export async function POST(request: Request) {
  return handle(async () => {
    const auth = await requireAuth(request, { permission: 'asset.write' });
    const body = bulkSchema.parse(await request.json());
    const project = await getProjectForTeam(body.projectId, auth.teamId);

    if (body.applicationId) {
      const app = await prisma.application.findFirst({ where: { id: body.applicationId, projectId: project.id } });
      if (!app) throw badRequest('所选应用不属于该项目');
    }

    const parsedCases = [];
    for (let i = 0; i < body.cases.length; i += 1) {
      const raw = body.cases[i] as Record<string, unknown>;
      const candidate = {
        ...raw,
        applicationId: (raw.applicationId as string | undefined) ?? body.applicationId ?? null,
        source: (raw.source as string | undefined) ?? body.defaultSource,
      };
      const parsed = caseInputSchema.safeParse(candidate);
      if (!parsed.success) {
        throw badRequest(`第 ${i + 1} 条用例校验失败：${parsed.error.issues[0]?.message || '格式不正确'}`, parsed.error.issues);
      }
      parsedCases.push(parsed.data);
    }
    await assertQuota(auth.teamId, 'cases', parsedCases.length);

    const created = await prisma.$transaction(
      parsedCases.map((item) =>
        prisma.testCase.create({
          data: {
            projectId: project.id,
            applicationId: item.applicationId ?? null,
            title: item.title,
            module: item.module,
            priority: item.priority,
            type: item.type,
            source: item.source,
            stepsJson: JSON.stringify(item.steps),
            expectedResult: item.expectedResult,
            tagsJson: JSON.stringify(item.tags),
            status: item.status,
          },
          select: { id: true, title: true },
        }),
      ),
    );

    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: 'cases.created',
      target: `project:${project.id}`,
      metadata: { count: created.length, source: body.defaultSource },
    });
    return ok({ created: created.length, ids: created.map((item) => item.id), cases: created }, 201);
  });
}
