import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import { handle, list, ok, badRequest, getPagination, parseJson } from '@/lib/api/http';
import { requireAuth, getProjectForTeam } from '@/lib/auth/context';
import { writeAudit } from '@/lib/audit';
import { EXECUTION_MODES, TEST_TYPES, type TestType } from '@/lib/constants';
import { enqueueTask } from '@/lib/executors/queue';
import { assertQuota } from '@/lib/billing/quota';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return handle(async () => {
    const auth = await requireAuth(request);
    const { page, pageSize, skip, take, url } = getPagination(request, { page: 1, pageSize: 20 });
    const projectId = url.searchParams.get('projectId');
    const applicationId = url.searchParams.get('applicationId');
    const status = url.searchParams.get('status');
    const keyword = url.searchParams.get('q')?.trim();

    if (projectId) await getProjectForTeam(projectId, auth.teamId);

    const where: Prisma.TestTaskWhereInput = {
      project: { teamId: auth.teamId },
      ...(projectId ? { projectId } : {}),
      ...(applicationId ? { applicationId } : {}),
      ...(status ? { status } : {}),
      ...(keyword ? { name: { contains: keyword } } : {}),
    };

    const [rows, total] = await Promise.all([
      prisma.testTask.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: {
          project: { select: { id: true, name: true, key: true } },
          application: { select: { id: true, name: true, platform: true } },
          creator: { select: { id: true, name: true } },
          reports: { orderBy: { createdAt: 'desc' }, take: 1, select: { id: true, score: true } },
          _count: { select: { results: true } },
        },
      }),
      prisma.testTask.count({ where }),
    ]);

    const data = rows.map((task) => {
      const summary = parseJson<{
        score?: number;
        passRate?: number;
        gate?: { passed: boolean; reasons?: string[] };
        executors?: { real?: number; simulated?: number };
        total?: number;
        passed?: number;
        failed?: number;
        skipped?: number;
        cancelled?: boolean;
        error?: string;
      }>(task.summaryJson, {});
      const report = task.reports[0] ?? null;
      return {
        id: task.id,
        name: task.name,
        status: task.status,
        progress: task.progress,
        types: parseJson<TestType[]>(task.typesJson, []),
        executionMode: task.executionMode,
        environment: task.environment,
        browser: task.browser,
        scheduledAt: task.scheduledAt?.toISOString() ?? null,
        startedAt: task.startedAt?.toISOString() ?? null,
        finishedAt: task.finishedAt?.toISOString() ?? null,
        createdAt: task.createdAt.toISOString(),
        project: task.project,
        application: task.application,
        creator: task.creator,
        report: report ? { id: report.id, score: report.score } : null,
        counts: task._count,
        summary: {
          score: summary.score ?? null,
          passRate: summary.passRate ?? null,
          gatePassed: summary.gate?.passed ?? null,
          gateFailures: summary.gate?.reasons ?? [],
          realExecutions: summary.executors?.real ?? 0,
          simulatedExecutions: summary.executors?.simulated ?? 0,
          total: summary.total ?? 0,
          passed: summary.passed ?? 0,
          failed: summary.failed ?? 0,
          skipped: summary.skipped ?? 0,
          cancelled: Boolean(summary.cancelled),
          error: summary.error ?? null,
        },
      };
    });
    return list(data, total, page, pageSize);
  });
}

const createSchema = z.object({
  projectId: z.string().min(1, '请选择所属项目'),
  applicationId: z.string().min(1, '请选择被测应用'),
  name: z.string().trim().min(2, '任务名称至少 2 个字符').max(120, '任务名称最多 120 个字符'),
  types: z.array(z.enum(TEST_TYPES)).min(1, '至少选择一种测试类型').max(5),
  caseIds: z.array(z.string().min(1)).min(1, '至少选择一条用例').max(60),
  executionMode: z.enum(EXECUTION_MODES).default('HYBRID'),
  environment: z.string().trim().min(1).max(80).default('标准测试环境'),
  browser: z.string().trim().min(1).max(40).default('Chrome'),
  scheduledAt: z.string().datetime({ offset: true }).nullable().optional(),
  startNow: z.boolean().optional().default(true),
});

export async function POST(request: Request) {
  return handle(async () => {
    const auth = await requireAuth(request, { permission: 'task.write' });
    const body = createSchema.parse(await request.json());
    const project = await getProjectForTeam(body.projectId, auth.teamId);

    const app = await prisma.application.findFirst({ where: { id: body.applicationId, projectId: project.id } });
    if (!app) throw badRequest('所选应用不属于该项目');

    const uniqueCaseIds = Array.from(new Set(body.caseIds));
    const cases = await prisma.testCase.findMany({
      where: { id: { in: uniqueCaseIds }, projectId: project.id },
      select: { id: true, title: true },
    });
    if (cases.length !== uniqueCaseIds.length) {
      throw badRequest('部分用例不存在或不属于该项目，请刷新后重新选择');
    }
    const uniqueTypes = Array.from(new Set(body.types));
    await assertQuota(auth.teamId, 'tasksPerMonth');

    const scheduledDate = body.scheduledAt ? new Date(body.scheduledAt) : null;
    const isFutureSchedule = Boolean(scheduledDate && scheduledDate.getTime() > Date.now());
    const isDraft = body.startNow === false || isFutureSchedule;

    const task = await prisma.testTask.create({
      data: {
        projectId: project.id,
        applicationId: app.id,
        creatorId: auth.user.id,
        name: body.name,
        typesJson: JSON.stringify(uniqueTypes),
        caseIdsJson: JSON.stringify(uniqueCaseIds),
        executionMode: body.executionMode,
        status: isDraft ? 'DRAFT' : 'QUEUED',
        progress: 0,
        environment: body.environment,
        browser: body.browser,
        scheduledAt: scheduledDate,
      },
      include: {
        project: { select: { id: true, name: true, key: true } },
        application: { select: { id: true, name: true, platform: true } },
      },
    });

    let queued = false;
    if (!isDraft) {
      enqueueTask(task.id, 150);
      queued = true;
    }
    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: 'task.created',
      target: `task:${task.id}`,
      metadata: {
        name: task.name,
        projectId: project.id,
        applicationId: app.id,
        types: uniqueTypes,
        caseCount: uniqueCaseIds.length,
        queued,
        scheduledAt: scheduledDate?.toISOString() ?? null,
      },
    });

    return ok(
      {
        id: task.id,
        name: task.name,
        status: task.status,
        progress: task.progress,
        queued,
        scheduledAt: task.scheduledAt?.toISOString() ?? null,
        project: task.project,
        application: task.application,
        createdAt: task.createdAt.toISOString(),
      },
      201,
    );
  });
}
