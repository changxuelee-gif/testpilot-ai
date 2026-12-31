import { prisma } from '@/lib/db/prisma';
import { parseJson } from '@/lib/api/http';
import { getEnv } from '@/lib/config';
import type { QualitySummary } from '@/lib/executors/scoring';
import type { LogEntry } from '@/lib/executors/types';

export interface ReportResultView {
  id: string;
  category: string;
  status: string;
  durationMs: number;
  score: number;
  errorMessage: string | null;
  metrics: Record<string, unknown>;
  logs: LogEntry[];
  artifacts: Array<{ type: string; name: string; url?: string; description?: string }>;
  testCase: { id: string; title: string; module: string; priority: string; type: string } | null;
  defects: Array<{ id: string; title: string; status: string; externalKey: string | null }>;
}

export interface ReportTrendPoint {
  date: string;
  score: number;
  passRate: number;
}

export interface ReportDetail {
  id: string;
  taskId: string;
  projectId: string;
  score: number;
  shareToken: string;
  createdAt: string;
  summary: QualitySummary & { reportId?: string; generatedAt?: string };
  trend: ReportTrendPoint[];
  task: {
    id: string;
    name: string;
    status: string;
    environment: string;
    browser: string;
    executionMode: string;
    types: string[];
    startedAt: string | null;
    finishedAt: string | null;
  };
  project: { id: string; name: string; key: string };
  application: { id: string; name: string; platform: string; baseUrl: string | null } | null;
  creator: { id: string; name: string } | null;
  results: ReportResultView[];
}

type ReportRecord = NonNullable<Awaited<ReturnType<typeof findReportRecord>>>;

async function findReportRecord(where: { id: string } | { shareToken: string }) {
  return prisma.report.findUnique({
    where,
    include: {
      project: { select: { id: true, name: true, key: true, teamId: true } },
      task: {
        include: {
          application: { select: { id: true, name: true, platform: true, baseUrl: true } },
          creator: { select: { id: true, name: true } },
        },
      },
    },
  });
}

export function serializeReport(record: ReportRecord, results: Array<{
  id: string;
  category: string;
  status: string;
  durationMs: number;
  score: number;
  errorMessage: string | null;
  metricsJson: string;
  logsJson: string;
  artifactsJson: string;
  testCase: { id: string; title: string; module: string; priority: string; type: string } | null;
  defects: Array<{ id: string; title: string; status: string; externalKey: string | null }>;
}>): ReportDetail {
  return {
    id: record.id,
    taskId: record.taskId,
    projectId: record.projectId,
    score: record.score,
    shareToken: record.shareToken,
    createdAt: record.createdAt.toISOString(),
    summary: parseJson<ReportDetail['summary']>(record.summaryJson, {
      score: record.score,
      passRate: 0,
      total: 0,
      passed: 0,
      failed: 0,
      skipped: 0,
      categoryScores: {},
      p95ResponseMs: 0,
      crashCount: 0,
      anrCount: 0,
      criticalFailures: [],
      gate: { threshold: 80, passed: false, reasons: [] },
      executors: { real: 0, simulated: 0, webPlaywright: 0, webFallback: 0, apiHttp: 0 },
    }),
    trend: parseJson<ReportTrendPoint[]>(record.trendJson, []),
    task: {
      id: record.task.id,
      name: record.task.name,
      status: record.task.status,
      environment: record.task.environment,
      browser: record.task.browser,
      executionMode: record.task.executionMode,
      types: parseJson<string[]>(record.task.typesJson, []),
      startedAt: record.task.startedAt ? record.task.startedAt.toISOString() : null,
      finishedAt: record.task.finishedAt ? record.task.finishedAt.toISOString() : null,
    },
    project: { id: record.project.id, name: record.project.name, key: record.project.key },
    application: record.task.application,
    creator: record.task.creator,
    results: results.map((result) => ({
      id: result.id,
      category: result.category,
      status: result.status,
      durationMs: result.durationMs,
      score: result.score,
      errorMessage: result.errorMessage,
      metrics: parseJson<Record<string, unknown>>(result.metricsJson, {}),
      logs: parseJson<LogEntry[]>(result.logsJson, []),
      artifacts: parseJson<ReportResultView['artifacts']>(result.artifactsJson, []),
      testCase: result.testCase
        ? {
            id: result.testCase.id,
            title: result.testCase.title,
            module: result.testCase.module,
            priority: result.testCase.priority,
            type: result.testCase.type,
          }
        : null,
      defects: result.defects,
    })),
  };
}

async function loadReport(record: ReportRecord): Promise<ReportDetail> {
  const results = await prisma.testResult.findMany({
    where: { taskId: record.taskId },
    include: {
      testCase: { select: { id: true, title: true, module: true, priority: true, type: true } },
      defects: { select: { id: true, title: true, status: true, externalKey: true } },
    },
    orderBy: { createdAt: 'asc' },
  });
  return serializeReport(record, results);
}

export async function getReportForTeam(reportId: string, teamId: string): Promise<ReportDetail | null> {
  const record = await findReportRecord({ id: reportId });
  if (!record || record.project.teamId !== teamId) return null;
  return loadReport(record);
}

export async function getReportByShareToken(shareToken: string): Promise<ReportDetail | null> {
  const record = await findReportRecord({ shareToken });
  if (!record) return null;
  return loadReport(record);
}

export function shareUrlForToken(token: string) {
  return `${getEnv().APP_URL.replace(/\/$/, '')}/share/report/${token}`;
}

/** 对外导出/分享的 JSON 数据：仅包含报告自身信息，不泄露团队内其他资源 */
export function reportExportPayload(detail: ReportDetail) {
  return {
    exportVersion: '1.0',
    exportedAt: new Date().toISOString(),
    reportId: detail.id,
    shareUrl: shareUrlForToken(detail.shareToken),
    project: { id: detail.project.id, name: detail.project.name, key: detail.project.key },
    application: detail.application,
    task: detail.task,
    score: detail.score,
    summary: detail.summary,
    trend: detail.trend,
    results: detail.results.map((result) => ({
      id: result.id,
      testCase: result.testCase ? { title: result.testCase.title, module: result.testCase.module, priority: result.testCase.priority } : null,
      category: result.category,
      status: result.status,
      durationMs: result.durationMs,
      score: result.score,
      errorMessage: result.errorMessage,
      metrics: result.metrics,
      logs: result.logs,
      artifacts: result.artifacts,
    })),
  };
}
