import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, list, ok, conflict, getPagination } from '@/lib/api/http';
import { requireAuth } from '@/lib/auth/context';
import { loadExampleBundle } from '@/lib/examples';
import { generateProjectToken, tokenPrefix } from '@/lib/security/crypto';
import { writeAudit } from '@/lib/audit';
import { assertQuota } from '@/lib/billing/quota';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return handle(async () => {
    const auth = await requireAuth(request);
    const { page, pageSize, skip, take } = getPagination(request, { page: 1, pageSize: 20 });
    const where = { teamId: auth.teamId };
    const [rows, total] = await Promise.all([
      prisma.project.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        skip,
        take,
        include: {
          _count: { select: { applications: true, testCases: true, tasks: true, defects: true, reports: true } },
          reports: { orderBy: { createdAt: 'desc' }, take: 1, select: { id: true, score: true, createdAt: true } },
        },
      }),
      prisma.project.count({ where }),
    ]);
    const data = rows.map((project) => ({
      id: project.id,
      name: project.name,
      description: project.description,
      key: project.key,
      qualityThreshold: project.qualityThreshold,
      ciTokenPrefix: project.ciTokenPrefix,
      createdAt: project.createdAt.toISOString(),
      updatedAt: project.updatedAt.toISOString(),
      counts: project._count,
      latestReport: project.reports[0]
        ? { id: project.reports[0].id, score: project.reports[0].score, createdAt: project.reports[0].createdAt.toISOString() }
        : null,
    }));
    return list(data, total, page, pageSize);
  });
}

const createSchema = z.object({
  name: z.string().trim().min(2, '项目名称至少 2 个字符').max(60, '项目名称最多 60 个字符'),
  description: z.string().trim().max(600).default(''),
  key: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z][A-Z0-9_]{1,11}$/, '项目标识需为 2-12 位大写字母、数字或下划线，且以字母开头'),
  qualityThreshold: z.coerce.number().min(0).max(100).default(80),
  loadExample: z.boolean().default(false),
});

export async function POST(request: Request) {
  return handle(async () => {
    const auth = await requireAuth(request, { permission: 'project.create' });
    const body = createSchema.parse(await request.json());
    const existing = await prisma.project.findUnique({
      where: { teamId_key: { teamId: auth.teamId, key: body.key } },
    });
    if (existing) throw conflict('当前团队已存在相同项目标识，请更换 Key');
    await assertQuota(auth.teamId, 'projects');

    const token = generateProjectToken();
    const project = await prisma.project.create({
      data: {
        teamId: auth.teamId,
        name: body.name,
        description: body.description,
        key: body.key,
        qualityThreshold: body.qualityThreshold,
        ciToken: token,
        ciTokenPrefix: tokenPrefix(token),
      },
    });

    let example: { apps: number; cases: number } | null = null;
    if (body.loadExample) {
      example = await loadExampleBundle(project.id);
    }

    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: 'project.created',
      target: `project:${project.id}`,
      metadata: { name: project.name, key: project.key, loadExample: body.loadExample },
    });

    return ok(
      {
        id: project.id,
        name: project.name,
        description: project.description,
        key: project.key,
        qualityThreshold: project.qualityThreshold,
        createdAt: project.createdAt.toISOString(),
        example,
      },
      201,
    );
  });
}
