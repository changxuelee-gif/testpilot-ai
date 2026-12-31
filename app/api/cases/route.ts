import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, list, ok, badRequest, getPagination, parseJson } from '@/lib/api/http';
import { requireAuth, getProjectForTeam } from '@/lib/auth/context';
import { writeAudit } from '@/lib/audit';
import { caseInputSchema } from '@/lib/case-input';
import { assertQuota } from '@/lib/billing/quota';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return handle(async () => {
    const auth = await requireAuth(request);
    const { page, pageSize, skip, take, url } = getPagination(request, { page: 1, pageSize: 20 });
    const projectId = url.searchParams.get('projectId');
    const applicationId = url.searchParams.get('applicationId');
    const moduleName = url.searchParams.get('module');
    const tag = url.searchParams.get('tag');
    const priority = url.searchParams.get('priority');
    const type = url.searchParams.get('type');
    const source = url.searchParams.get('source');
    const status = url.searchParams.get('status');
    const keyword = url.searchParams.get('q')?.trim();

    if (projectId) await getProjectForTeam(projectId, auth.teamId);

    const where = {
      project: { teamId: auth.teamId },
      ...(projectId ? { projectId } : {}),
      ...(applicationId ? { applicationId } : {}),
      ...(moduleName ? { module: moduleName } : {}),
      ...(tag ? { tagsJson: { contains: `"${tag}"` } } : {}),
      ...(priority ? { priority } : {}),
      ...(type ? { type } : {}),
      ...(source ? { source } : {}),
      ...(status ? { status } : {}),
      ...(keyword ? { OR: [{ title: { contains: keyword } }, { module: { contains: keyword } }] } : {}),
    };

    const [rows, total] = await Promise.all([
      prisma.testCase.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        skip,
        take,
        include: {
          application: { select: { id: true, name: true, platform: true } },
          project: { select: { id: true, name: true, key: true } },
          _count: { select: { results: true } },
        },
      }),
      prisma.testCase.count({ where }),
    ]);
    const data = rows.map((item) => ({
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
      project: item.project,
      resultCount: item._count.results,
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
    }));
    return list(data, total, page, pageSize);
  });
}

const createSchema = caseInputSchema.extend({ projectId: z.string().min(1, '请选择所属项目') });

export async function POST(request: Request) {
  return handle(async () => {
    const auth = await requireAuth(request, { permission: 'asset.write' });
    const body = createSchema.parse(await request.json());
    const project = await getProjectForTeam(body.projectId, auth.teamId);
    await assertQuota(auth.teamId, 'cases');

    let applicationId = body.applicationId ?? null;
    if (applicationId) {
      const app = await prisma.application.findFirst({ where: { id: applicationId, projectId: project.id } });
      if (!app) throw badRequest('所选应用不属于该项目');
    } else {
      applicationId = null;
    }

    const created = await prisma.testCase.create({
      data: {
        projectId: project.id,
        applicationId,
        title: body.title,
        module: body.module,
        priority: body.priority,
        type: body.type,
        source: body.source,
        stepsJson: JSON.stringify(body.steps),
        expectedResult: body.expectedResult,
        tagsJson: JSON.stringify(body.tags),
        status: body.status,
      },
      include: { application: { select: { id: true, name: true, platform: true } } },
    });
    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: 'case.created',
      target: `case:${created.id}`,
      metadata: { title: created.title, projectId: project.id, source: created.source },
    });
    return ok(
      {
        id: created.id,
        title: created.title,
        module: created.module,
        priority: created.priority,
        type: created.type,
        source: created.source,
        steps: parseJson<unknown[]>(created.stepsJson, []),
        expectedResult: created.expectedResult,
        tags: parseJson<string[]>(created.tagsJson, []),
        status: created.status,
        application: created.application,
        applicationId: created.applicationId,
        projectId: created.projectId,
        version: created.version,
        createdAt: created.createdAt.toISOString(),
      },
      201,
    );
  });
}
