import { prisma } from '@/lib/db/prisma';
import { parseJson } from '@/lib/api/http';
import type { TestType } from '@/lib/constants';
import type { LogEntry } from '@/lib/executors/types';

export interface TaskDetailResult {
  id: string;
  caseId: string | null;
  category: string;
  status: string;
  durationMs: number;
  score: number;
  metrics: Record<string, unknown>;
  errorMessage: string | null;
  logs: LogEntry[];
  artifacts: Array<Record<string, unknown>>;
  createdAt: string;
  testCase: { id: string; title: string; priority: string; type: string } | null;
  defectCount: number;
}

export interface TaskDetail {
  id: string;
  name: string;
  status: string;
  progress: number;
  types: TestType[];
  caseIds: string[];
  executionMode: string;
  environment: string;
  browser: string;
  scheduledAt: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  project: { id: string; name: string; key: string; qualityThreshold: number };
  application: { id: string | null; name: string | null; platform: string | null; baseUrl: string | null };
  creator: { id: string; name: string; email: string };
  summary: Record<string, unknown>;
  report: {
    id: string;
    score: number;
    shareToken: string;
    createdAt: string;
    detailUrl: string;
    projectUrl: string;
    shareUrl: string;
  } | null;
  results: TaskDetailResult[];
}

export async function getTaskDetailForTeam(taskId: string, teamId: string): Promise<TaskDetail | null> {
  const task = await prisma.testTask.findFirst({
    where: { id: taskId, project: { teamId } },
    include: {
      project: { select: { id: true, name: true, key: true, qualityThreshold: true } },
      application: { select: { id: true, name: true, platform: true, baseUrl: true, configJson: true } },
      creator: { select: { id: true, name: true, email: true } },
      results: {
        orderBy: { createdAt: 'asc' },
        include: {
          testCase: { select: { id: true, title: true, priority: true, type: true } },
          _count: { select: { defects: true } },
        },
      },
      reports: {
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: { id: true, score: true, shareToken: true, createdAt: true },
      },
    },
  });
  if (!task) return null;

  const summary = parseJson<Record<string, unknown>>(task.summaryJson, {});
  const report = task.reports[0] ?? null;
  return {
    id: task.id,
    name: task.name,
    status: task.status,
    progress: task.progress,
    types: parseJson<TestType[]>(task.typesJson, []),
    caseIds: parseJson<string[]>(task.caseIdsJson, []),
    executionMode: task.executionMode,
    environment: task.environment,
    browser: task.browser,
    scheduledAt: task.scheduledAt?.toISOString() ?? null,
    startedAt: task.startedAt?.toISOString() ?? null,
    finishedAt: task.finishedAt?.toISOString() ?? null,
    createdAt: task.createdAt.toISOString(),
    updatedAt: task.updatedAt.toISOString(),
    project: task.project,
    application: {
      id: task.application?.id ?? null,
      name: task.application?.name ?? null,
      platform: task.application?.platform ?? null,
      baseUrl: task.application?.baseUrl ?? null,
    },
    creator: task.creator,
    summary,
    report: report
      ? {
          id: report.id,
          score: report.score,
          shareToken: report.shareToken,
          createdAt: report.createdAt.toISOString(),
          detailUrl: `/reports/${report.id}`,
          projectUrl: `/projects/${task.project.id}/reports/${report.id}`,
          shareUrl: `/share/report/${report.shareToken}`,
        }
      : null,
    results: task.results.map((result) => ({
      id: result.id,
      caseId: result.caseId,
      category: result.category,
      status: result.status,
      durationMs: result.durationMs,
      score: result.score,
      metrics: parseJson<Record<string, unknown>>(result.metricsJson, {}),
      errorMessage: result.errorMessage,
      logs: parseJson<LogEntry[]>(result.logsJson, []),
      artifacts: parseJson<Array<Record<string, unknown>>>(result.artifactsJson, []),
      createdAt: result.createdAt.toISOString(),
      testCase: result.testCase,
      defectCount: result._count.defects,
    })),
  };
}
