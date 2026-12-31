import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, ok, badRequest } from '@/lib/api/http';
import { requireAuth, getProjectForTeam } from '@/lib/auth/context';
import { writeAudit } from '@/lib/audit';
import { parseImportContent } from '@/lib/case-input';
import { assertQuota } from '@/lib/billing/quota';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const importSchema = z.object({
  projectId: z.string().min(1),
  applicationId: z.string().nullable().optional(),
  format: z.enum(['csv', 'json']).default('csv'),
  content: z.string().min(1, '导入内容不能为空').max(300_000, '导入内容过大（上限 300KB）'),
});

export async function POST(request: Request) {
  return handle(async () => {
    const auth = await requireAuth(request, { permission: 'asset.write' });
    const body = importSchema.parse(await request.json());
    const project = await getProjectForTeam(body.projectId, auth.teamId);

    if (body.applicationId) {
      const app = await prisma.application.findFirst({ where: { id: body.applicationId, projectId: project.id } });
      if (!app) throw badRequest('所选应用不属于该项目');
    }

    const parsedRows = parseImportContent(body.format, body.content);
    const valid = parsedRows.filter((row) => row.input).slice(0, 200);
    const errors = parsedRows.filter((row) => row.error).slice(0, 20).map((row) => ({ row: row.index, title: row.title, error: row.error }));

    if (valid.length === 0) {
      throw badRequest('没有可导入的有效用例，请检查格式与必填列', errors);
    }
    await assertQuota(auth.teamId, 'cases', valid.length);

    const created = await prisma.$transaction(
      valid.map((row) =>
        prisma.testCase.create({
          data: {
            projectId: project.id,
            applicationId: body.applicationId ?? null,
            title: row.input!.title,
            module: row.input!.module,
            priority: row.input!.priority,
            type: row.input!.type,
            source: 'IMPORTED',
            stepsJson: JSON.stringify(row.input!.steps),
            expectedResult: row.input!.expectedResult,
            tagsJson: JSON.stringify(row.input!.tags),
            status: row.input!.status,
          },
          select: { id: true, title: true },
        }),
      ),
    );

    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: 'cases.imported',
      target: `project:${project.id}`,
      metadata: { format: body.format, created: created.length, skipped: errors.length },
    });
    return ok({ created: created.length, skipped: errors.length, errors, ids: created.map((item) => item.id) }, 201);
  });
}
