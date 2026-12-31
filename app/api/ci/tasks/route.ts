import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, ok, badRequest, tooMany } from '@/lib/api/http';
import { authenticateCi, ciPollUrl, ciReportUrl } from '@/lib/ci';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { writeAudit } from '@/lib/audit';
import { enqueueTask } from '@/lib/executors/queue';
import { EXECUTION_MODES, TEST_TYPES, type TestType } from '@/lib/constants';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const schema = z.object({
  projectId: z.string().optional(),
  applicationId: z.string().min(1, 'applicationId 必填'),
  name: z.string().trim().min(2).max(120).optional(),
  types: z.array(z.enum(TEST_TYPES)).min(1).optional(),
  caseIds: z.array(z.string().min(1)).max(60).optional(),
  executionMode: z.enum(EXECUTION_MODES).optional().default('HYBRID'),
  environment: z.string().trim().max(80).optional(),
  browser: z.string().trim().max(40).optional(),
});

export async function POST(request: Request) {
  return handle(async () => {
    const ci = await authenticateCi(request);
    if (ci.projectId) {
      const rate = await checkRateLimit(`ci:${ci.projectId}`, 60, 60 * 1000);
      if (!rate.allowed) throw tooMany('CI 触发过于频繁，请稍后重试');
    }
    const body = schema.parse(await request.json());
    if (body.projectId && body.projectId !== ci.projectId) {
      throw badRequest('projectId 与 Token 所属项目不一致');
    }
    const app = await prisma.application.findFirst({
      where: { id: body.applicationId, projectId: ci.projectId },
    });
    if (!app) throw badRequest('applicationId 不存在或不属于该 Token 的项目');

    const types = Array.from(new Set((body.types || TEST_TYPES) as TestType[]));
    let caseIds = Array.from(new Set(body.caseIds || []));
    if (caseIds.length) {
      const validCases = await prisma.testCase.findMany({
        where: { id: { in: caseIds }, projectId: ci.projectId },
        select: { id: true },
      });
      if (validCases.length !== caseIds.length) throw badRequest('caseIds 中包含不存在或不属于该项目的用例');
    } else {
      const appCases = await prisma.testCase.findMany({
        where: { applicationId: app.id, projectId: ci.projectId, status: 'ACTIVE' },
        orderBy: { updatedAt: 'desc' },
        take: 12,
        select: { id: true },
      });
      caseIds = appCases.map((item) => item.id);
      if (!caseIds.length) throw badRequest('该应用下没有可用例，请先创建用例或显式传入 caseIds');
    }

    const project = await prisma.project.findUnique({ where: { id: ci.projectId }, select: { team: { select: { ownerId: true } } } });
    if (!project) throw badRequest('Token 所属项目不存在');
    const task = await prisma.testTask.create({
      data: {
        projectId: ci.projectId,
        applicationId: app.id,
        creatorId: project.team.ownerId,
        name: body.name || `CI 流水线测试 · ${ci.projectKey}`,
        typesJson: JSON.stringify(types),
        caseIdsJson: JSON.stringify(caseIds),
        executionMode: body.executionMode,
        status: 'QUEUED',
        progress: 0,
        environment: body.environment || 'CI 流水线环境',
        browser: body.browser || 'Chrome',
      },
    });
    enqueueTask(task.id, 150);
    await writeAudit({
      teamId: ci.teamId,
      actorId: null,
      action: 'ci.task.created',
      target: `task:${task.id}`,
      metadata: { projectId: ci.projectId, tokenPrefix: ci.tokenPrefix, applicationId: app.id, types, caseCount: caseIds.length },
    });

    return ok(
      {
        taskId: task.id,
        status: task.status,
        projectId: ci.projectId,
        projectKey: ci.projectKey,
        application: { id: app.id, name: app.name, platform: app.platform },
        types,
        caseIds,
        pollUrl: ciPollUrl(task.id),
        statusUrl: `${ciPollUrl(task.id)}`,
        reportUrlTemplate: ciReportUrl(ci.projectId, '{reportId}'),
        exitCodes: { passed: 0, gateFailed: 1, taskFailed: 2, timeout: 3 },
        createdAt: task.createdAt.toISOString(),
      },
      201,
    );
  });
}

export async function GET() {
  return ok({ message: '请使用 POST 创建 CI 测试任务，Authorization: Bearer <项目 Token>' });
}
