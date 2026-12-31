import { prisma } from '@/lib/db/prisma';
import { handle, list, getPagination, parseJson } from '@/lib/api/http';
import { requireAuth, getProjectForTeam } from '@/lib/auth/context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return handle(async () => {
    const auth = await requireAuth(request);
    const { page, pageSize, skip, take, url } = getPagination(request, { page: 1, pageSize: 20 });
    const projectId = url.searchParams.get('projectId');
    if (projectId) await getProjectForTeam(projectId, auth.teamId);

    const where = {
      project: { teamId: auth.teamId },
      ...(projectId ? { projectId } : {}),
    };
    const [rows, total] = await Promise.all([
      prisma.report.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: {
          project: { select: { id: true, name: true, key: true } },
          task: {
            select: {
              id: true,
              name: true,
              status: true,
              environment: true,
              browser: true,
              application: { select: { id: true, name: true, platform: true } },
              creator: { select: { id: true, name: true } },
            },
          },
        },
      }),
      prisma.report.count({ where }),
    ]);

    const data = rows.map((report) => {
      const summary = parseJson<{
        score?: number;
        passRate?: number;
        total?: number;
        passed?: number;
        failed?: number;
        skipped?: number;
        p95ResponseMs?: number;
        crashCount?: number;
        anrCount?: number;
        categoryScores?: Record<string, { score: number; total: number; passed: number; failed: number }>;
        criticalFailures?: unknown[];
        gate?: { passed: boolean; threshold: number; reasons: string[] };
        executors?: { real: number; simulated: number };
      }>(report.summaryJson, {});
      return {
        id: report.id,
        score: report.score,
        shareToken: report.shareToken,
        shareUrl: `/share/report/${report.shareToken}`,
        createdAt: report.createdAt.toISOString(),
        project: report.project,
        task: report.task,
        summary: {
          score: summary.score ?? report.score,
          passRate: summary.passRate ?? 0,
          total: summary.total ?? 0,
          passed: summary.passed ?? 0,
          failed: summary.failed ?? 0,
          skipped: summary.skipped ?? 0,
          p95ResponseMs: summary.p95ResponseMs ?? 0,
          crashCount: summary.crashCount ?? 0,
          anrCount: summary.anrCount ?? 0,
          criticalFailureCount: summary.criticalFailures?.length ?? 0,
          categoryScores: summary.categoryScores ?? {},
          gate: summary.gate ?? { passed: false, threshold: 80, reasons: [] },
          executors: summary.executors ?? { real: 0, simulated: 0 },
        },
      };
    });
    return list(data, total, page, pageSize);
  });
}
