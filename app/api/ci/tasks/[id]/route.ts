import { prisma } from '@/lib/db/prisma';
import { handle, ok, notFound, parseJson } from '@/lib/api/http';
import { authenticateCi, ciPollUrl, ciReportUrl } from '@/lib/ci';
import { getEnv } from '@/lib/config';
import type { TestType } from '@/lib/constants';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const ci = await authenticateCi(request);
    const task = await prisma.testTask.findFirst({
      where: { id: params.id, projectId: ci.projectId },
      include: {
        application: { select: { id: true, name: true, platform: true } },
        reports: { orderBy: { createdAt: 'desc' }, take: 1, select: { id: true, score: true, shareToken: true, createdAt: true } },
      },
    });
    if (!task) throw notFound('任务不存在或不属于该 Token 的项目');

    const summary = parseJson<{
      score?: number;
      passRate?: number;
      total?: number;
      passed?: number;
      failed?: number;
      skipped?: number;
      gate?: { passed: boolean; reasons?: string[]; threshold?: number };
      executors?: { real?: number; simulated?: number };
      cancelled?: boolean;
      error?: string;
      criticalFailures?: number;
    }>(task.summaryJson, {});
    const report = task.reports[0] ?? null;
    const completed = task.status === 'COMPLETED';
    const gatePassed = completed ? Boolean(summary.gate?.passed) : null;
    let exitCode: number | null = null;
    if (completed) exitCode = gatePassed ? 0 : 1;
    else if (task.status === 'FAILED' || task.status === 'CANCELLED') exitCode = 2;

    const appUrl = getEnv().APP_URL.replace(/\/$/, '');
    return ok({
      taskId: task.id,
      name: task.name,
      status: task.status,
      progress: task.progress,
      projectId: ci.projectId,
      application: task.application,
      types: parseJson<TestType[]>(task.typesJson, []),
      description: completed
        ? gatePassed
          ? '质量门禁通过，可继续发布流水线'
          : '质量门禁未通过，建议阻断流水线'
        : task.status === 'FAILED'
          ? '测试任务执行失败'
          : task.status === 'CANCELLED'
            ? '测试任务已取消'
            : '任务执行中，请继续轮询',
      createdAt: task.createdAt.toISOString(),
      startedAt: task.startedAt?.toISOString() ?? null,
      finishedAt: task.finishedAt?.toISOString() ?? null,
      summary: {
        score: summary.score ?? null,
        passRate: summary.passRate ?? null,
        total: summary.total ?? 0,
        passed: summary.passed ?? 0,
        failed: summary.failed ?? 0,
        skipped: summary.skipped ?? 0,
        threshold: summary.gate?.threshold ?? null,
        gatePassed,
        gateFailures: summary.gate?.reasons ?? [],
        criticalFailures: summary.criticalFailures ?? 0,
        realExecutions: summary.executors?.real ?? 0,
        simulatedExecutions: summary.executors?.simulated ?? 0,
        error: summary.error ?? null,
      },
      report: report
        ? {
            id: report.id,
            score: report.score,
            createdAt: report.createdAt.toISOString(),
            reportUrl: ciReportUrl(ci.projectId, report.id),
            shareUrl: `/share/report/${report.shareToken}`,
          }
        : null,
      pollUrl: ciPollUrl(task.id),
      reportUrl: report ? `${appUrl}${ciReportUrl(ci.projectId, report.id)}` : null,
      exitCode,
    });
  });
}
