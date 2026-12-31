import path from 'path';
import { prisma } from '@/lib/db/prisma';
import { parseJson } from '@/lib/api/http';
import { generateShareToken } from '@/lib/security/crypto';
import { runApiCase, runApiPerformance, runHttpProbeSecurity, runWebPerformance } from '@/lib/executors/api';
import { runSimulatedCase } from '@/lib/executors/simulate';
import { createWebSession } from '@/lib/executors/web';
import { summarizeResults, type QualitySummary } from '@/lib/executors/scoring';
import type {
  CaseExecutionInput,
  ExecutionOutput,
  ExecutableApp,
  ExecutableCase,
  WebCheckOptions,
  WebSession,
} from '@/lib/executors/types';
import type { CaseStep } from '@/lib/ai/types';
import type { TestType } from '@/lib/constants';
import { TEST_TYPE_LABELS } from '@/lib/constants';

interface PlannedJob {
  category: TestType;
  testCase: ExecutableCase;
  index: number;
}

function errorOutput(message: string, label: string, executor: ExecutionOutput['executor'] = 'simulated'): ExecutionOutput {
  return {
    status: 'FAILED',
    durationMs: 0,
    score: 0,
    metrics: { error: message, simulated: executor === 'simulated', executor },
    errorMessage: message,
    logs: [{ time: new Date().toISOString(), level: 'error', message }],
    artifacts: [],
    executor,
    simulated: executor === 'simulated',
    executorLabel: label,
  };
}

export function planJobs(types: TestType[], cases: ExecutableCase[], platform: string): PlannedJob[] {
  const jobs: PlannedJob[] = [];
  const first = cases[0];
  if (!first) return jobs;
  let index = 0;
  for (const category of types) {
    let selected: ExecutableCase[] = [];
    if (category === 'FUNCTIONAL') selected = cases;
    else if (category === 'API') {
      if (platform === 'API') selected = cases;
      else {
        const apiCases = cases.filter((item) => item.type === 'API');
        selected = apiCases.length ? apiCases : [first];
      }
    } else {
      selected = [first];
    }
    for (const testCase of selected) {
      jobs.push({ category, testCase, index: index++ });
    }
  }
  return jobs;
}

async function runWebCheck(
  input: CaseExecutionInput,
  session: WebSession,
): Promise<ExecutionOutput> {
  if (!input.app.baseUrl) return errorOutput('应用未配置 baseUrl，无法执行 Web 检查', 'Web 检查器', 'web-http-fallback');
  const mode: WebCheckOptions['mode'] = input.category === 'UI_COMPATIBILITY' ? 'ui' : 'functional';
  const artifactDir = path.join(process.cwd(), 'public', 'artifacts', input.taskId);
  const check = await session.check(input.app.baseUrl, {
    mode,
    allowLocal: input.app.config?.allowLocal === true,
    browserName: input.browser,
    artifactDir,
    artifactBase: `case-${input.testCase.id.slice(-6)}`,
  });
  const metrics: Record<string, unknown> = {
    ...check.metrics,
    executor: check.executor,
    simulated: false,
    executorLabel: check.label,
    browser: input.browser,
    mode,
  };
  return {
    status: check.passed ? 'PASSED' : 'FAILED',
    durationMs: check.durationMs,
    score: check.score,
    metrics,
    errorMessage: check.errorMessage,
    logs: check.logs,
    artifacts: check.artifacts,
    executor: check.executor,
    simulated: false,
    executorLabel: check.label,
  };
}

async function executeJob(
  input: CaseExecutionInput,
  webSession?: WebSession,
): Promise<ExecutionOutput> {
  const { app, category } = input;
  if (app.platform === 'WEB') {
    if (category === 'FUNCTIONAL' || category === 'UI_COMPATIBILITY') {
      if (!webSession) return errorOutput('Web 检查会话不可用', 'Web 检查器', 'web-http-fallback');
      return runWebCheck(input, webSession);
    }
    if (category === 'PERFORMANCE') return runWebPerformance(input);
    if (category === 'API') return runApiCase(input);
    return runHttpProbeSecurity(input);
  }
  if (app.platform === 'API') {
    if (category === 'FUNCTIONAL' || category === 'API') return runApiCase(input);
    if (category === 'PERFORMANCE') return runApiPerformance(input);
    if (category === 'SECURITY_PRIVACY') return runHttpProbeSecurity(input);
    return runSimulatedCase(input);
  }
  return runSimulatedCase(input);
}

export async function executeTask(taskId: string): Promise<void> {
  const task = await prisma.testTask.findUnique({
    where: { id: taskId },
    include: { project: true, application: true },
  });
  if (!task) return;
  if (task.status === 'CANCELLED' || task.status === 'COMPLETED') return;

  try {
    const claimed = await prisma.testTask.updateMany({
      where: { id: taskId, status: { in: ['QUEUED', 'DRAFT', 'FAILED'] } },
      data: { status: 'RUNNING', startedAt: new Date(), finishedAt: null, progress: 0, summaryJson: null },
    });
    if (claimed.count === 0) return;

    await prisma.testResult.deleteMany({ where: { taskId } });
    await prisma.report.deleteMany({ where: { taskId } });
    await prisma.testTask.update({ where: { id: taskId }, data: { status: 'RUNNING', startedAt: task.startedAt ?? new Date() } });

    const types = parseJson<TestType[]>(task.typesJson, []);
    const caseIds = parseJson<string[]>(task.caseIdsJson, []);
    const rawCases = await prisma.testCase.findMany({
      where: { id: { in: caseIds }, projectId: task.projectId },
    });
    const caseMap = new Map(rawCases.map((item) => [item.id, item]));
    const orderedCases = caseIds.map((id) => caseMap.get(id)).filter((item): item is NonNullable<typeof item> => Boolean(item));

    const appRecord = task.application;
    if (!appRecord) {
      await failTask(taskId, '任务未关联可用应用，无法执行');
      return;
    }
    const appConfig = parseJson<Record<string, unknown>>(appRecord.configJson, {});
    const executableApp: ExecutableApp = {
      id: appRecord.id,
      name: appRecord.name,
      platform: appRecord.platform,
      baseUrl: appRecord.baseUrl,
      config: appConfig,
    };
    const executableCases: ExecutableCase[] = orderedCases.map((item) => ({
      id: item.id,
      title: item.title,
      module: item.module,
      priority: item.priority,
      type: item.type,
      expectedResult: item.expectedResult,
      steps: parseJson<CaseStep[]>(item.stepsJson, []),
    }));

    const jobs = planJobs(types, executableCases, executableApp.platform);
    if (!jobs.length) {
      await failTask(taskId, '未选择有效的测试类型或用例，无法执行');
      return;
    }

    const webSession = executableApp.platform === 'WEB' ? createWebSession() : undefined;
    let cancelled = false;
    try {
      for (let i = 0; i < jobs.length; i += 1) {
        const latest = await prisma.testTask.findUnique({ where: { id: taskId }, select: { status: true } });
        if (!latest || latest.status === 'CANCELLED') {
          cancelled = true;
          break;
        }
        const job = jobs[i];
        const baseInput: CaseExecutionInput = {
          taskId,
          projectId: task.projectId,
          category: job.category,
          app: executableApp,
          testCase: job.testCase,
          environment: task.environment,
          browser: task.browser,
          executionMode: task.executionMode,
          index: job.index,
          webSession,
        };
        let output: ExecutionOutput;
        try {
          output = await executeJob(baseInput, webSession);
        } catch (error) {
          const message = error instanceof Error ? error.message : '执行器异常';
          output = errorOutput(message, TEST_TYPE_LABELS[job.category] || job.category);
        }
        await prisma.testResult.create({
          data: {
            taskId,
            caseId: job.testCase.id,
            category: job.category,
            status: output.status,
            durationMs: output.durationMs,
            score: output.score,
            metricsJson: JSON.stringify({
              ...output.metrics,
              executor: output.executor,
              simulated: output.simulated,
              executorLabel: output.executorLabel,
              environment: task.environment,
              browser: task.browser,
            }),
            errorMessage: output.errorMessage ?? null,
            logsJson: JSON.stringify(output.logs),
            artifactsJson: JSON.stringify(output.artifacts),
          },
        });
        const progress = Math.min(99, Math.round(((i + 1) / jobs.length) * 100));
        const cancelledCheck = await prisma.testTask.findUnique({ where: { id: taskId }, select: { status: true } });
        if (cancelledCheck?.status === 'CANCELLED') {
          cancelled = true;
          break;
        }
        await prisma.testTask.update({ where: { id: taskId }, data: { progress } });
      }
    } finally {
      if (webSession) await webSession.close();
    }

    if (cancelled) {
      await prisma.testTask.updateMany({
        where: { id: taskId, status: 'RUNNING' },
        data: { status: 'CANCELLED', finishedAt: new Date() },
      });
      return;
    }

    const results = await prisma.testResult.findMany({
      where: { taskId },
      include: { testCase: { select: { id: true, title: true, priority: true, type: true } } },
      orderBy: { createdAt: 'asc' },
    });
    if (!results.length) {
      await failTask(taskId, '执行器未产生任何结果');
      return;
    }

    const threshold = task.project.qualityThreshold ?? 80;
    const summary: QualitySummary & { reportId?: string; generatedAt?: string } = summarizeResults(results, threshold);
    const previousReports = await prisma.report.findMany({
      where: { projectId: task.projectId },
      orderBy: { createdAt: 'desc' },
      take: 8,
      select: { createdAt: true, score: true, summaryJson: true },
    });
    const trend = previousReports
      .reverse()
      .map((report) => {
        const prev = parseJson<{ passRate?: number }>(report.summaryJson, {});
        return {
          date: report.createdAt.toISOString(),
          score: report.score,
          passRate: typeof prev.passRate === 'number' ? prev.passRate : 0,
        };
      });
    const now = new Date();
    trend.push({ date: now.toISOString(), score: summary.score, passRate: summary.passRate });

    const report = await prisma.report.create({
      data: {
        taskId,
        projectId: task.projectId,
        score: summary.score,
        summaryJson: JSON.stringify(summary),
        trendJson: JSON.stringify(trend),
        shareToken: generateShareToken(),
      },
    });
    summary.reportId = report.id;
    summary.generatedAt = now.toISOString();
    const summaryJson = JSON.stringify(summary);
    await prisma.report.update({ where: { id: report.id }, data: { summaryJson } });
    const taskUpdated = await prisma.testTask.updateMany({
      where: { id: taskId, status: 'RUNNING' },
      data: { status: 'COMPLETED', progress: 100, finishedAt: now, summaryJson },
    });
    if (taskUpdated.count > 0) {
      try {
        const notify = await import('@/lib/integrations/notify');
        void notify
          .notifyProjectEvent(task.projectId, summary.gate.passed ? 'task.completed' : 'task.failed', {
            taskId,
            taskName: task.name,
            projectName: task.project.name,
            score: summary.score,
            gatePassed: summary.gate.passed,
            reportId: report.id,
            failed: summary.failed,
          })
          .catch(() => undefined);
      } catch {
        // 通知失败不影响任务与报告保存
      }
    }
  } catch (error) {
    console.error('[executor] task failed', error);
    await failTask(taskId, error instanceof Error ? error.message : '任务执行异常');
  }
}

async function failTask(taskId: string, message: string) {
  await prisma.testTask.updateMany({
    where: { id: taskId, status: { in: ['QUEUED', 'RUNNING', 'DRAFT'] } },
    data: {
      status: 'FAILED',
      finishedAt: new Date(),
      summaryJson: JSON.stringify({ error: message }),
    },
  });
}
