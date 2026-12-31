'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  AlertTriangle,
  Bug,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  FileBarChart2,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  Terminal,
  XCircle,
} from 'lucide-react';
import { apiGet, apiSend, errorMessage } from '@/lib/client';
import {
  EXECUTION_MODE_LABELS,
  PLATFORM_LABELS,
  RESULT_STATUS_LABELS,
  TEST_TYPES,
  TEST_TYPE_LABELS,
} from '@/lib/constants';
import type { TaskDetail, TaskDetailResult } from '@/lib/task-detail';
import type { QualitySummary } from '@/lib/executors/scoring';
import { formatDateTime, formatDuration, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/states';
import {
  DefectCreateDialog,
  type DefectMember,
  type DefectSource,
} from '@/components/domain/defect-create-dialog';
import {
  PlatformBadge,
  PriorityBadge,
  ResultStatusBadge,
  SimulatedBadge,
  TaskStatusBadge,
  TestTypeBadge,
} from '@/components/domain/status-badge';

const LOG_LEVEL_STYLE: Record<string, string> = {
  info: 'text-sky-300',
  warn: 'text-amber-300',
  error: 'text-red-300',
  success: 'text-emerald-300',
};

function shortTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
}

function safeText(value: unknown, max = 1200): string {
  let text: string;
  try {
    text = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
  } catch {
    text = String(value);
  }
  if (text === undefined) return '';
  return text.length > max ? `${text.slice(0, max)}\n…（内容较长，共 ${text.length} 字符）` : text;
}

function isSimulated(result: TaskDetailResult): boolean {
  return result.metrics.simulated === true || result.metrics.executor === 'simulated';
}

function executorLabel(result: TaskDetailResult): string {
  const label = result.metrics.executorLabel;
  if (typeof label === 'string' && label) return label;
  return isSimulated(result) ? '模拟执行器' : '真实执行器';
}

function LogList({ logs }: { logs: TaskDetailResult['logs'] }) {
  if (!logs.length) {
    return <p className="text-[12.5px] text-muted">该结果未产生步骤日志。</p>;
  }
  return (
    <ol className="space-y-1.5">
      {logs.map((log, index) => (
        <li key={`${log.time}-${index}`} className="rounded-control border border-line bg-sidebar/60 px-2.5 py-1.5">
          <div className="flex items-start gap-2">
            <span className="mt-0.5 shrink-0 font-mono text-[11px] tabular-nums text-slate-500">{shortTime(log.time)}</span>
            <span className={cn('shrink-0 text-[11px] font-medium uppercase', LOG_LEVEL_STYLE[log.level] || 'text-muted')}>
              {log.level}
            </span>
            <span className="min-w-0 flex-1 break-words text-[12.5px] leading-relaxed text-slate-200">{log.message}</span>
          </div>
          {log.data !== undefined ? (
            <details className="mt-1.5 pl-[52px]">
              <summary className="cursor-pointer text-[11.5px] text-brand-cyan">查看数据明细</summary>
              <pre className="mt-1 max-h-64 overflow-auto rounded-control border border-line bg-canvas/80 p-2 font-mono text-[11px] leading-relaxed text-slate-300">
                {safeText(log.data)}
              </pre>
            </details>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

function ResultDetail({ result, onDefect, canWrite }: { result: TaskDetailResult; onDefect: (result: TaskDetailResult) => void; canWrite: boolean }) {
  const metricEntries = Object.entries(result.metrics).filter(([key]) => !['executorLabel'].includes(key));
  const artifacts = result.artifacts.map((item) => ({
    type: String(item.type ?? 'link'),
    name: String(item.name ?? '执行产物'),
    url: typeof item.url === 'string' ? item.url : '',
    description: typeof item.description === 'string' ? item.description : '',
  }));
  return (
    <div className="space-y-4 border-t border-line/70 px-4 py-4">
      {result.errorMessage ? (
        <div role="alert" className="flex items-start gap-2 rounded-control border border-danger/30 bg-danger/[0.08] px-3 py-2.5">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
          <div className="min-w-0">
            <div className="text-[12.5px] font-medium text-red-200">失败原因</div>
            <p className="mt-0.5 break-words text-[12.5px] leading-relaxed text-slate-200">{result.errorMessage}</p>
          </div>
        </div>
      ) : null}

      <div>
        <div className="mb-2 flex items-center gap-1.5 text-[12.5px] font-semibold text-ink">
          <Terminal className="h-3.5 w-3.5 text-brand-cyan" /> 执行步骤与日志
        </div>
        <LogList logs={result.logs} />
      </div>

      <div>
        <div className="mb-2 text-[12.5px] font-semibold text-ink">指标与请求数据</div>
        {metricEntries.length ? (
          <dl className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {metricEntries.map(([key, value]) => (
              <div key={key} className="rounded-control border border-line bg-sidebar/60 px-2.5 py-1.5">
                <dt className="truncate text-[11px] text-muted">{key}</dt>
                <dd className="mt-0.5 break-all text-[12.5px] text-slate-200 tabular-nums">
                  {typeof value === 'object' && value !== null ? safeText(value, 200) : String(value ?? '—')}
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="text-[12.5px] text-muted">该结果未采集到结构化指标。</p>
        )}
      </div>

      {artifacts.length ? (
        <div>
          <div className="mb-2 text-[12.5px] font-semibold text-ink">截图与附件</div>
          <div className="grid gap-2 sm:grid-cols-2">
            {artifacts.map((item, index) => {
              const isImage = /\.(png|jpe?g|webp|gif)$/i.test(item.url) || item.type === 'screenshot';
              return (
                <div key={`${item.name}-${index}`} className="overflow-hidden rounded-control border border-line bg-sidebar/60">
                  {item.url ? (
                    <a href={item.url} target="_blank" rel="noreferrer" className="block">
                      {isImage ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={item.url} alt={item.name} className="max-h-56 w-full object-contain bg-canvas" loading="lazy" />
                      ) : null}
                      <div className="flex items-center gap-1.5 px-2.5 py-1.5 text-[12px] text-brand-cyan">
                        <ExternalLink className="h-3 w-3" /> {item.name}
                      </div>
                    </a>
                  ) : (
                    <div className="px-2.5 py-1.5 text-[12px] text-slate-300">{item.name}</div>
                  )}
                  {item.description ? <p className="px-2.5 pb-2 text-[11.5px] text-muted">{item.description}</p> : null}
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[12px] text-muted">
          执行器：{executorLabel(result)} · 耗时 {formatDuration(result.durationMs)} · 得分 {formatNumber(result.score)}
        </span>
        <div className="flex items-center gap-2">
          {result.defectCount > 0 ? (
            <Link href="/defects" className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }))}>
              <Bug className="h-3.5 w-3.5" /> 已关联 {result.defectCount} 个缺陷
            </Link>
          ) : null}
          <Button size="sm" variant="danger-outline" disabled={!canWrite} onClick={() => onDefect(result)}>
            <Bug className="h-3.5 w-3.5" /> 提交缺陷
          </Button>
        </div>
      </div>
    </div>
  );
}

export function TaskDetailView({
  initialTask,
  members,
  canWrite,
}: {
  initialTask: TaskDetail;
  members: DefectMember[];
  canWrite: boolean;
}) {
  const router = useRouter();
  const [task, setTask] = React.useState<TaskDetail>(initialTask);
  const [activeCategory, setActiveCategory] = React.useState<string>('ALL');
  const [expandedId, setExpandedId] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [defectSource, setDefectSource] = React.useState<DefectSource | null>(null);
  const [defectOpen, setDefectOpen] = React.useState(false);
  const [now, setNow] = React.useState(() => Date.now());
  const [pollError, setPollError] = React.useState<string | null>(null);
  const previousStatus = React.useRef(task.status);

  const isActive = task.status === 'QUEUED' || task.status === 'RUNNING';

  React.useEffect(() => {
    if (!isActive) return;
    let stopped = false;
    const timer = window.setInterval(async () => {
      try {
        const next = await apiGet<TaskDetail>(`/api/tasks/${task.id}`);
        if (stopped) return;
        setTask(next);
        setPollError(null);
      } catch (error) {
        if (!stopped) setPollError(errorMessage(error, '获取任务进度失败'));
      }
    }, 1200);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [isActive, task.id]);

  React.useEffect(() => {
    if (!isActive) return;
    const timer = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, [isActive]);

  React.useEffect(() => {
    if (previousStatus.current !== task.status) {
      const prev = previousStatus.current;
      previousStatus.current = task.status;
      if ((prev === 'QUEUED' || prev === 'RUNNING') && task.status === 'COMPLETED') {
        toast.success('测试任务已完成', { description: '已生成质量报告，可查看五类结果与失败详情' });
        router.refresh();
      }
      if ((prev === 'QUEUED' || prev === 'RUNNING') && task.status === 'FAILED') {
        toast.error('测试任务执行失败', { description: '请查看任务摘要与日志定位原因' });
        router.refresh();
      }
    }
  }, [task.status, router]);

  const summary = task.summary as Partial<QualitySummary> & { cancelled?: boolean; reason?: string };
  const results = task.results;
  const failedResults = results.filter((item) => item.status === 'FAILED');
  const categoryCounts = React.useMemo(() => {
    const map: Record<string, { total: number; failed: number }> = {};
    for (const item of results) {
      if (!map[item.category]) map[item.category] = { total: 0, failed: 0 };
      map[item.category].total += 1;
      if (item.status === 'FAILED') map[item.category].failed += 1;
    }
    return map;
  }, [results]);

  const filteredResults = activeCategory === 'ALL' ? results : results.filter((item) => item.category === activeCategory);
  const elapsed =
    task.startedAt != null
      ? Math.max(0, (task.finishedAt ? new Date(task.finishedAt).getTime() : isActive ? now : Date.now()) - new Date(task.startedAt).getTime())
      : 0;

  async function runAction(key: string, url: string, successMessage: string, onDone?: (data: { id: string }) => void) {
    setBusy(key);
    try {
      const data = await apiSend<{ id: string; status?: string }>(url, 'POST');
      toast.success(successMessage);
      onDone?.(data);
      if (!onDone) {
        const next = await apiGet<TaskDetail>(`/api/tasks/${task.id}`);
        setTask(next);
        router.refresh();
      }
    } catch (error) {
      toast.error(errorMessage(error, '操作失败'));
    } finally {
      setBusy(null);
    }
  }

  function handleDefect(result: TaskDetailResult) {
    setDefectSource({
      resultId: result.id,
      caseTitle: result.testCase?.title ?? null,
      category: result.category,
      errorMessage: result.errorMessage,
      environment: task.environment,
      browser: task.browser,
      taskName: task.name,
      logs: result.logs.map((item) => ({ time: item.time, level: item.level, message: item.message })),
      artifacts: result.artifacts.map((item) => ({
        type: String(item.type ?? 'link'),
        name: String(item.name ?? '执行产物'),
        url: typeof item.url === 'string' ? item.url : undefined,
        description: typeof item.description === 'string' ? item.description : undefined,
      })),
    });
    setDefectOpen(true);
  }

  function jumpToFailure(result: TaskDetailResult) {
    setActiveCategory(result.category);
    setExpandedId(result.id);
    window.requestAnimationFrame(() => {
      const el = document.getElementById(`result-${result.id}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  return (
    <div className="space-y-4">
      {pollError ? (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-control border border-danger/30 bg-danger/[0.08] px-3 py-2 text-[12.5px] text-red-200">
          <span>进度轮询暂时失败：{pollError}，将自动重试。</span>
          <Button
            size="sm"
            variant="secondary"
            onClick={async () => {
              try {
                setTask(await apiGet<TaskDetail>(`/api/tasks/${task.id}`));
                setPollError(null);
              } catch (error) {
                setPollError(errorMessage(error, '获取任务进度失败'));
              }
            }}
          >
            <RefreshCw className="h-3.5 w-3.5" /> 立即刷新
          </Button>
        </div>
      ) : null}

      <Card>
        <CardContent className="p-4 sm:p-5">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <TaskStatusBadge status={task.status} />
                <span className="text-[12px] text-muted">
                  {task.project.name} · {task.application.name || '未关联应用'}
                </span>
                {task.application.platform ? <PlatformBadge platform={task.application.platform} /> : null}
              </div>
              <h1 className="mt-2 break-words text-[22px] font-semibold leading-tight tracking-[-0.01em] text-ink">{task.name}</h1>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12.5px] text-muted">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {task.startedAt ? formatDateTime(task.startedAt) : task.scheduledAt ? `计划 ${formatDateTime(task.scheduledAt)}` : '尚未开始'}
                </span>
                <span>耗时 {formatDuration(elapsed)}</span>
                <span>执行方式 {EXECUTION_MODE_LABELS[task.executionMode] || task.executionMode}</span>
                <span>
                  {task.environment}
                  {task.browser ? ` · ${task.browser}` : ''}
                </span>
                <span>创建人 {task.creator.name}</span>
              </div>
              <div className="mt-3">
                <div className="mb-1.5 flex items-center justify-between text-[12px]">
                  <span className="text-muted">
                    {isActive ? (task.status === 'QUEUED' ? '已进入执行队列，等待调度…' : '正在执行测试用例…') : `进度 ${task.progress}%`}
                  </span>
                  <span className="tabular-nums text-ink">{task.progress}%</span>
                </div>
                <div
                  className="h-2 overflow-hidden rounded-full bg-hover"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={task.progress}
                  aria-label="任务执行进度"
                >
                  <div
                    className={cn(
                      'h-full rounded-full bg-gradient-to-r from-brand to-brand-cyan transition-[width] duration-200',
                      isActive && 'animate-pulse',
                    )}
                    style={{ width: `${Math.max(2, task.progress)}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {task.report ? (
                <Link href={task.report.detailUrl} className={cn(buttonVariants({ size: 'sm' }))}>
                  <FileBarChart2 className="h-3.5 w-3.5" /> 查看报告
                </Link>
              ) : null}
              {canWrite && task.status === 'DRAFT' ? (
                <Button
                  size="sm"
                  disabled={busy !== null}
                  onClick={() => runAction('start', `/api/tasks/${task.id}/start`, '任务已启动')}
                >
                  {busy === 'start' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />} 启动任务
                </Button>
              ) : null}
              {canWrite && (task.status === 'COMPLETED' || task.status === 'FAILED') ? (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy !== null}
                  onClick={() => runAction('rerun', `/api/tasks/${task.id}/start`, '已重新提交执行，结果将覆盖原报告')}
                >
                  {busy === 'rerun' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />} 重新执行
                </Button>
              ) : null}
              {canWrite && ['DRAFT', 'QUEUED', 'RUNNING', 'FAILED'].includes(task.status) ? (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy !== null}
                  onClick={() => {
                    if (!window.confirm('确认取消该测试任务？取消后需重新创建或重跑才能继续执行。')) return;
                    runAction('cancel', `/api/tasks/${task.id}/cancel`, '任务已取消');
                  }}
                >
                  {busy === 'cancel' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <XCircle className="h-3.5 w-3.5" />} 取消
                </Button>
              ) : null}
              {canWrite && failedResults.length > 0 ? (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy !== null}
                  onClick={() =>
                    runAction('rerun-failed', `/api/tasks/${task.id}/rerun-failed`, '已创建失败用例重跑任务', (data) => {
                      router.push(`/tasks/${data.id}`);
                    })
                  }
                >
                  {busy === 'rerun-failed' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />} 失败用例重跑
                </Button>
              ) : null}
              {canWrite ? (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy !== null}
                  onClick={() =>
                    runAction('duplicate', `/api/tasks/${task.id}/duplicate`, '已复制为定时草稿任务', (data) => {
                      router.push(`/tasks/${data.id}`);
                    })
                  }
                >
                  {busy === 'duplicate' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Copy className="h-3.5 w-3.5" />} 复制
                </Button>
              ) : null}
            </div>
          </div>

          {task.report || summary.total !== undefined ? (
            <div className="mt-4 flex flex-wrap items-center gap-2 rounded-control border border-line bg-sidebar/60 px-3 py-2.5 text-[12.5px]">
              {task.report ? (
                <span className="font-semibold text-ink">
                  质量分 <span className="text-[16px] tabular-nums text-brand-cyan">{formatNumber(task.report.score)}</span>
                </span>
              ) : null}
              {summary.passed !== undefined ? (
                <span className="text-emerald-300">通过 {summary.passed}</span>
              ) : null}
              {summary.failed !== undefined ? <span className="text-red-300">失败 {summary.failed}</span> : null}
              {summary.skipped !== undefined ? <span className="text-muted">跳过 {summary.skipped}</span> : null}
              {summary.executors ? (
                <>
                  <span className="text-cyan-300">真实执行 {summary.executors.real}</span>
                  <span className="text-amber-300">模拟执行 {summary.executors.simulated}</span>
                </>
              ) : null}
              {summary.gate ? (
                <span className={summary.gate.passed ? 'text-emerald-300' : 'text-amber-300'}>
                  门禁{summary.gate.passed ? '通过' : '阻断'}（阈值 {summary.gate.threshold}）
                </span>
              ) : null}
              {summary.cancelled ? <span className="text-muted">任务已取消{summary.reason ? `：${summary.reason}` : ''}</span> : null}
            </div>
          ) : null}
        </CardContent>
      </Card>

      {results.length === 0 ? (
        isActive ? (
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center gap-2 text-[13px] text-muted">
                <Loader2 className="h-4 w-4 animate-spin text-brand-cyan" />
                {task.status === 'QUEUED' ? '任务在队列中，即将开始执行，结果将实时出现…' : '正在执行首批用例，结果即将生成…'}
              </div>
              <div className="mt-4 space-y-3" aria-hidden="true">
                {[0, 1, 2].map((item) => (
                  <div key={item} className="h-16 animate-pulse rounded-control border border-line bg-hover/50" />
                ))}
              </div>
            </CardContent>
          </Card>
        ) : (
          <EmptyState
            icon={<Terminal className="h-5 w-5" />}
            title="暂无执行结果"
            description={
              task.status === 'DRAFT'
                ? '该任务为定时草稿，启动或等待调度执行后将生成真实结果与报告。'
                : task.status === 'CANCELLED'
                  ? '任务在执行完成前被取消，没有可展示的完整结果。'
                  : '任务未产生结果记录，可能因执行异常失败，请查看日志或重新执行。'
            }
          />
        )
      ) : (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0 space-y-3">
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="五类测试结果">
              <button
                type="button"
                role="tab"
                aria-selected={activeCategory === 'ALL'}
                onClick={() => setActiveCategory('ALL')}
                className={cn(
                  'rounded-control border px-3 py-1.5 text-[12.5px] transition-colors',
                  activeCategory === 'ALL' ? 'border-brand/60 bg-brand/15 text-blue-100' : 'border-line bg-card text-muted hover:text-ink',
                )}
              >
                全部 <span className="ml-1 tabular-nums opacity-70">{results.length}</span>
              </button>
              {TEST_TYPES.map((type) => {
                const count = categoryCounts[type]?.total ?? 0;
                const selected = activeCategory === type;
                return (
                  <button
                    key={type}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveCategory(type)}
                    className={cn(
                      'rounded-control border px-3 py-1.5 text-[12.5px] transition-colors',
                      selected ? 'border-brand/60 bg-brand/15 text-blue-100' : 'border-line bg-card text-muted hover:text-ink',
                    )}
                  >
                    {TEST_TYPE_LABELS[type]} <span className="ml-1 tabular-nums opacity-70">{count}</span>
                    {categoryCounts[type]?.failed ? (
                      <span className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-red-400 align-middle" aria-label={`${categoryCounts[type].failed} 条失败`} />
                    ) : null}
                  </button>
                );
              })}
            </div>

            <div className="space-y-2.5">
              {filteredResults.length === 0 ? (
                <EmptyState
                  icon={<Terminal className="h-5 w-5" />}
                  title={`${TEST_TYPE_LABELS[activeCategory] || '该分类'}暂无结果`}
                  description="该测试类型尚未产生结果；请检查任务创建时是否勾选了对应测试类型，或重新执行任务。"
                />
              ) : (
                filteredResults.map((result) => {
                  const expanded = expandedId === result.id;
                  const simulated = isSimulated(result);
                  return (
                    <div key={result.id} id={`result-${result.id}`} className={cn('console-card overflow-hidden', expanded && 'border-brand/40')}>
                      <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                        <button
                          type="button"
                          onClick={() => setExpandedId(expanded ? null : result.id)}
                          aria-expanded={expanded}
                          className="flex min-w-0 flex-1 items-start gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60"
                        >
                          <span className="mt-0.5 shrink-0 text-muted">
                            {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                          </span>
                          <span className="min-w-0">
                            <span className="flex flex-wrap items-center gap-2">
                              <span className="break-words text-[13.5px] font-medium text-ink">
                                {result.testCase?.title || `${TEST_TYPE_LABELS[result.category] || result.category}检查`}
                              </span>
                              <ResultStatusBadge status={result.status} />
                              <SimulatedBadge simulated={simulated} />
                            </span>
                            <span className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-muted">
                              <TestTypeBadge type={result.category} />
                              {result.testCase?.priority ? <PriorityBadge priority={result.testCase.priority} /> : null}
                              <span className="tabular-nums">耗时 {formatDuration(result.durationMs)}</span>
                              <span className="tabular-nums">得分 {formatNumber(result.score)}</span>
                              <span>{executorLabel(result)}</span>
                            </span>
                          </span>
                        </button>
                        <div className="flex shrink-0 items-center gap-1.5 pl-6 sm:pl-0">
                          <Button size="sm" variant="ghost" onClick={() => setExpandedId(expanded ? null : result.id)}>
                            {expanded ? '收起' : '详情'}
                          </Button>
                          <Button size="sm" variant="danger-outline" disabled={!canWrite} onClick={() => handleDefect(result)}>
                            <Bug className="h-3.5 w-3.5" /> 缺陷
                          </Button>
                        </div>
                      </div>
                      {expanded ? <ResultDetail result={result} onDefect={handleDefect} canWrite={canWrite} /> : null}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <aside className="min-w-0 xl:sticky xl:top-4 xl:self-start">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
                <CardTitle className="flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4 text-red-300" /> 失败列表
                </CardTitle>
                <span className="rounded-full border border-danger/30 bg-danger/10 px-2 py-0.5 text-[11.5px] tabular-nums text-red-200">
                  {failedResults.length} 条
                </span>
              </CardHeader>
              <CardContent>
                {failedResults.length === 0 ? (
                  <p className="text-[12.5px] leading-relaxed text-muted">
                    当前任务没有失败结果。若仍存在失败，任务完成后会在此列出并支持快速定位与提交缺陷。
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {failedResults.map((result) => (
                      <li key={result.id}>
                        <button
                          type="button"
                          onClick={() => jumpToFailure(result)}
                          className="w-full rounded-control border border-line bg-sidebar/60 px-3 py-2 text-left transition-colors hover:border-danger/40 hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11.5px] text-brand-cyan">{TEST_TYPE_LABELS[result.category] || result.category}</span>
                            <span className="text-[11px] tabular-nums text-slate-500">{formatDuration(result.durationMs)}</span>
                          </div>
                          <div className="mt-0.5 truncate text-[12.5px] font-medium text-ink">
                            {result.testCase?.title || '未关联用例'}
                          </div>
                          {result.errorMessage ? (
                            <div className="mt-0.5 line-clamp-2 text-[11.5px] leading-relaxed text-red-200/80">{result.errorMessage}</div>
                          ) : null}
                          <div className="mt-1 flex items-center gap-2 text-[11px] text-muted">
                            <span>{RESULT_STATUS_LABELS[result.status] || result.status}</span>
                            {result.defectCount > 0 ? <span className="text-amber-300">已提 {result.defectCount} 个缺陷</span> : <span>未提缺陷</span>}
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mt-3 border-t border-line/70 pt-3 text-[12px] text-muted">
                  任务类型：
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {task.types.map((type) => (
                      <TestTypeBadge key={type} type={type} />
                    ))}
                  </div>
                  关联用例 {task.caseIds.length} 条
                  {task.application.platform && task.application.platform !== 'WEB' && task.application.platform !== 'API' ? (
                    <p className="mt-2 text-amber-300/90">
                      {PLATFORM_LABELS[task.application.platform]}平台当前使用模拟适配器生成演示结果，不代表真实设备数据。
                    </p>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          </aside>
        </div>
      )}

      <DefectCreateDialog
        open={defectOpen}
        onOpenChange={setDefectOpen}
        projectId={task.project.id}
        source={defectSource}
        members={members}
        onCreated={() => {
          setExpandedId(defectSource?.resultId ?? null);
          apiGet<TaskDetail>(`/api/tasks/${task.id}`)
            .then((next) => setTask(next))
            .catch(() => undefined);
          router.refresh();
        }}
      />
    </div>
  );
}
