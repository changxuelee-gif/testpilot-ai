'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  AlertTriangle,
  Bug,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  FileBarChart2,
  Gauge,
  Lock,
  Printer,
  ShieldCheck,
  ShieldAlert,
  Terminal,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  EXECUTION_MODE_LABELS,
  PLATFORM_LABELS,
  TEST_TYPES,
  TEST_TYPE_DESCRIPTIONS,
  TEST_TYPE_LABELS,
} from '@/lib/constants';
import { formatDateTime, formatDuration, formatNumber } from '@/lib/format';
import type { ReportDetail, ReportResultView } from '@/lib/reports';
import {
  TrendChart,
  type TrendPoint,
} from '@/components/domain/charts';
import { ScoreRing } from '@/components/domain/score-ring';
import { CopyButton } from '@/components/domain/copy-button';
import { DefectCreateDialog, type DefectMember, type DefectSource } from '@/components/domain/defect-create-dialog';
import {
  DefectStatusBadge,
  PlatformBadge,
  PriorityBadge,
  ResultStatusBadge,
  SimulatedBadge,
  TaskStatusBadge,
  TestTypeBadge,
} from '@/components/domain/status-badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/states';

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

function safeText(value: unknown, max = 1400): string {
  let text: string;
  try {
    text = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
  } catch {
    text = String(value);
  }
  if (text === undefined) return '';
  return text.length > max ? `${text.slice(0, max)}\n…（内容较长，共 ${text.length} 字符）` : text;
}

function isSimulatedResult(result: ReportResultView): boolean {
  return result.metrics.simulated === true || result.metrics.executor === 'simulated';
}

function executorLabel(result: ReportResultView): string {
  const label = result.metrics.executorLabel;
  if (typeof label === 'string' && label) return label;
  return isSimulatedResult(result) ? '模拟执行器' : '真实执行器';
}

function ReportResultDetails({ result }: { result: ReportResultView }) {
  const metricEntries = Object.entries(result.metrics).filter(([key]) => key !== 'executorLabel');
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
          <Terminal className="h-3.5 w-3.5 text-brand-cyan" /> 步骤与日志
        </div>
        {result.logs.length ? (
          <ol className="space-y-1.5">
            {result.logs.map((log, index) => (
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
        ) : (
          <p className="text-[12.5px] text-muted">该结果未产生步骤日志。</p>
        )}
      </div>

      <div>
        <div className="mb-2 text-[12.5px] font-semibold text-ink">请求与指标数据</div>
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

      {result.artifacts.length ? (
        <div>
          <div className="mb-2 text-[12.5px] font-semibold text-ink">截图与附件</div>
          <div className="grid gap-2 sm:grid-cols-2">
            {result.artifacts.map((item, index) => {
              const isImage = item.type === 'screenshot' || (item.url ? /\.(png|jpe?g|webp|gif)$/i.test(item.url) : false);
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

      {result.defects.length ? (
        <div>
          <div className="mb-2 flex items-center gap-1.5 text-[12.5px] font-semibold text-ink">
            <Bug className="h-3.5 w-3.5 text-red-300" /> 关联缺陷
          </div>
          <div className="flex flex-wrap gap-2">
            {result.defects.map((defect) => (
              <span
                key={defect.id}
                className="inline-flex items-center gap-2 rounded-control border border-line bg-sidebar/60 px-2.5 py-1.5 text-[12px]"
              >
                <DefectStatusBadge status={defect.status} />
                <span className="max-w-[260px] truncate text-slate-200">{defect.title}</span>
                {defect.externalKey ? <span className="text-brand-cyan">{defect.externalKey}</span> : null}
              </span>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function ReportView({
  report,
  publicView = false,
  canWrite = false,
  members = [],
  exportBase,
  backHref,
}: {
  report: ReportDetail;
  publicView?: boolean;
  canWrite?: boolean;
  members?: DefectMember[];
  exportBase?: string;
  backHref?: string;
}) {
  const router = useRouter();
  const [activeCategory, setActiveCategory] = React.useState('ALL');
  const [expandedId, setExpandedId] = React.useState<string | null>(report.results.find((item) => item.status === 'FAILED')?.id ?? null);
  const [defectOpen, setDefectOpen] = React.useState(false);
  const [defectSource, setDefectSource] = React.useState<DefectSource | null>(null);
  const [shareOrigin, setShareOrigin] = React.useState('');

  React.useEffect(() => {
    setShareOrigin(window.location.origin);
  }, []);

  const summary = report.summary;
  const gate = summary.gate;
  const results = report.results;
  const failedResults = results.filter((item) => item.status === 'FAILED');
  const exportPrefix = exportBase ?? `/api/reports/${report.id}/export`;
  const shareLink = `${shareOrigin || ''}/share/report/${report.shareToken}`;

  const trendPoints: TrendPoint[] = report.trend.map((point) => {
    const date = new Date(point.date);
    return {
      label: Number.isNaN(date.getTime())
        ? point.date
        : new Intl.DateTimeFormat('zh-CN', { month: '2-digit', day: '2-digit' }).format(date),
      score: Number(point.score.toFixed(1)),
      passRate: Number(point.passRate.toFixed(1)),
      date: point.date,
    };
  });

  function handleDefect(result: ReportResultView) {
    setDefectSource({
      resultId: result.id,
      caseTitle: result.testCase?.title ?? null,
      category: result.category,
      errorMessage: result.errorMessage,
      environment: report.task.environment,
      browser: report.task.browser,
      taskName: report.task.name,
      logs: result.logs.map((item) => ({ time: item.time, level: item.level, message: item.message })),
      artifacts: result.artifacts.map((item) => ({
        type: item.type,
        name: item.name,
        url: item.url,
        description: item.description,
      })),
    });
    setDefectOpen(true);
  }

  function jumpToFailure(result: ReportResultView) {
    setActiveCategory(result.category);
    setExpandedId(result.id);
    window.requestAnimationFrame(() => {
      document.getElementById(`report-result-${result.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  const filteredResults = activeCategory === 'ALL' ? results : results.filter((item) => item.category === activeCategory);
  const allDefects = results.flatMap((result) =>
    result.defects.map((defect) => ({ ...defect, resultStatus: result.status, caseTitle: result.testCase?.title ?? '未关联用例', category: result.category })),
  );

  const totalDuration =
    report.task.startedAt && report.task.finishedAt
      ? new Date(report.task.finishedAt).getTime() - new Date(report.task.startedAt).getTime()
      : null;

  return (
    <div className="space-y-4">
      {publicView ? (
        <div className="flex flex-wrap items-center gap-2 rounded-control border border-brand/30 bg-brand/[0.08] px-3 py-2 text-[12.5px] text-blue-100 print:hidden">
          <Lock className="h-3.5 w-3.5" /> 公开只读报告链接：无需登录即可查看本报告，无法访问团队内其他项目数据。
        </div>
      ) : null}

      <Card>
        <CardContent className="p-4 sm:p-5">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <ScoreRing
                score={report.score}
                sublabel={gate.passed ? '质量门禁通过' : '质量门禁阻断'}
                className="shrink-0"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <TaskStatusBadge status={report.task.status} />
                  {report.application?.platform ? <PlatformBadge platform={report.application.platform} /> : null}
                  {gate.passed ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11.5px] text-emerald-300">
                      <ShieldCheck className="h-3 w-3" /> 门禁通过（≥ {gate.threshold}）
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11.5px] text-amber-300">
                      <ShieldAlert className="h-3 w-3" /> 门禁阻断（阈值 {gate.threshold}）
                    </span>
                  )}
                </div>
                <h1 className="mt-2 break-words text-[22px] font-semibold leading-tight tracking-[-0.01em] text-ink">
                  {report.task.name}
                </h1>
                <p className="mt-1 text-[12.5px] text-muted">
                  {report.project.name} · {report.application?.name || '未关联应用'} · 报告生成于 {formatDateTime(report.createdAt)}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12.5px] text-muted">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    {report.task.startedAt ? formatDateTime(report.task.startedAt) : '—'}
                  </span>
                  <span>总耗时 {formatDuration(totalDuration)}</span>
                  <span>执行方式 {EXECUTION_MODE_LABELS[report.task.executionMode] || report.task.executionMode}</span>
                  <span>
                    {report.task.environment}
                    {report.task.browser ? ` · ${report.task.browser}` : ''}
                  </span>
                  {report.creator ? <span>执行人 {report.creator.name}</span> : null}
                </div>
                {gate.reasons.length ? (
                  <ul className="mt-2.5 space-y-1 text-[12px] text-amber-200/90">
                    {gate.reasons.map((reason, index) => (
                      <li key={index} className="flex items-start gap-1.5">
                        <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" /> {reason}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 print:hidden lg:justify-end">
              {!publicView ? (
                <Link href={`/tasks/${report.taskId}`} className={cn(buttonVariants({ size: 'sm' }))}>
                  <Terminal className="h-3.5 w-3.5" /> {canWrite ? '查看 / 重跑任务' : '查看任务'}
                </Link>
              ) : null}
              <a href={`${exportPrefix}?format=html`} className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }))} download>
                <Download className="h-3.5 w-3.5" /> 导出 HTML
              </a>
              <a href={`${exportPrefix}?format=json`} className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }))} download>
                <Download className="h-3.5 w-3.5" /> 导出 JSON
              </a>
              <CopyButton text={publicView ? shareLink : `${shareOrigin || ''}/share/report/${report.shareToken}`} label="复制分享链接" variant="secondary" size="sm" />
              <Button variant="ghost" size="sm" onClick={() => window.print()}>
                <Printer className="h-3.5 w-3.5" /> 打印
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-[12.5px] text-muted">
              用例通过率 <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-1">
              <span className="text-[28px] font-semibold leading-none tabular-nums text-ink">{formatNumber(summary.passRate)}</span>
              <span className="text-[13px] text-muted">%</span>
            </div>
            <p className="mt-2 text-[12px] text-muted">
              通过 {summary.passed} / 共 {summary.total}，失败 <span className="text-red-300">{summary.failed}</span>，跳过 {summary.skipped}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-[12.5px] text-muted">
              P95 响应 <Gauge className="h-4 w-4 text-brand-cyan" />
            </div>
            <div className="mt-2 flex items-baseline gap-1">
              <span className="text-[28px] font-semibold leading-none tabular-nums text-ink">{formatNumber(summary.p95ResponseMs)}</span>
              <span className="text-[13px] text-muted">ms</span>
            </div>
            <p className="mt-2 text-[12px] text-muted">
              崩溃 {summary.crashCount} 次 · ANR {summary.anrCount} 次
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-[12.5px] text-muted">
              真实 / 模拟执行 <FileBarChart2 className="h-4 w-4 text-blue-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-[28px] font-semibold leading-none tabular-nums text-cyan-300">{summary.executors.real}</span>
              <span className="text-[13px] text-muted">/</span>
              <span className="text-[22px] font-semibold leading-none tabular-nums text-amber-300">{summary.executors.simulated}</span>
            </div>
            <p className="mt-2 text-[12px] text-muted">
              Web Playwright {summary.executors.webPlaywright} · Web HTTP 回退 {summary.executors.webFallback} · API HTTP {summary.executors.apiHttp}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-[12.5px] text-muted">
              严重缺陷 / 关联缺陷 <Bug className="h-4 w-4 text-red-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-1">
              <span className="text-[28px] font-semibold leading-none tabular-nums text-red-300">{summary.criticalFailures.length}</span>
              <span className="text-[13px] text-muted">条关键失败</span>
            </div>
            <p className="mt-2 text-[12px] text-muted">
              已关联缺陷 {allDefects.length} 个
              {summary.executors.simulated > 0 ? <span className="block text-amber-300/90">包含模拟执行结果，不代表真实设备性能</span> : null}
            </p>
          </CardContent>
        </Card>
      </div>

      {summary.criticalFailures.length ? (
        <div className="rounded-card border border-danger/30 bg-danger/[0.06] p-4">
          <div className="flex items-center gap-1.5 text-[13px] font-semibold text-red-200">
            <AlertTriangle className="h-4 w-4" /> 关键失败（P0 / 安全隐私 / 高严重级别）
          </div>
          <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
            {summary.criticalFailures.map((item) => (
              <li key={item.resultId} className="flex items-center gap-2 text-[12.5px] text-slate-200">
                <span className="rounded-control border border-line bg-card px-1.5 py-0.5 text-[11px] text-muted">
                  {TEST_TYPE_LABELS[item.category] || item.category}
                </span>
                <PriorityBadge priority={item.priority} />
                <span className="truncate">{item.title}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle>质量趋势（同一项目历史任务）</CardTitle>
          </CardHeader>
          <CardContent>
            {trendPoints.length > 1 ? (
              <TrendChart data={trendPoints} />
            ) : (
              <p className="rounded-control border border-dashed border-line bg-sidebar/40 px-4 py-8 text-center text-[12.5px] text-muted">
                当前项目仅有 1 次报告，暂无趋势对比数据；继续执行测试任务后此处将展示质量分与通过率趋势。
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle>五类测试分类得分</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {TEST_TYPES.map((type) => {
              const item = summary.categoryScores[type];
              const score = item ? item.score : null;
              return (
                <div key={type}>
                  <div className="flex items-center justify-between gap-2 text-[12.5px]">
                    <div className="min-w-0">
                      <span className="font-medium text-ink">{TEST_TYPE_LABELS[type]}</span>
                      <span className="ml-1.5 text-[11.5px] text-muted">{TEST_TYPE_DESCRIPTIONS[type]}</span>
                    </div>
                    <span className="shrink-0 tabular-nums text-ink">
                      {score === null ? '—' : formatNumber(score)}
                      {item ? <span className="ml-1 text-[11px] text-muted">({item.passed}/{item.total})</span> : null}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-hover">
                    <div
                      className={cn(
                        'h-full rounded-full',
                        score === null ? 'bg-slate-600' : score >= 85 ? 'bg-emerald-400' : score >= 70 ? 'bg-brand-cyan' : 'bg-amber-400',
                      )}
                      style={{ width: `${score === null ? 0 : Math.max(3, score)}%` }}
                    />
                  </div>
                  {item ? (
                    <div className="mt-1 text-[11px] text-muted">
                      通过 {item.passed} · 失败 <span className={item.failed ? 'text-red-300' : ''}>{item.failed}</span> · 跳过 {item.skipped} · 权重 {Math.round(item.weight * 100)}%
                    </div>
                  ) : (
                    <div className="mt-1 text-[11px] text-muted">本次任务未包含该测试类型</div>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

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
              const list = results.filter((item) => item.category === type);
              const failed = list.filter((item) => item.status === 'FAILED').length;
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
                  {TEST_TYPE_LABELS[type]} <span className="ml-1 tabular-nums opacity-70">{list.length}</span>
                  {failed ? <span className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-red-400 align-middle" aria-label={`${failed} 条失败`} /> : null}
                </button>
              );
            })}
          </div>

          {filteredResults.length === 0 ? (
            <EmptyState
              icon={<FileBarChart2 className="h-5 w-5" />}
              title={`${TEST_TYPE_LABELS[activeCategory] || '该分类'}暂无结果`}
              description="该测试类型在本次任务中没有执行结果；可在新建任务时勾选对应测试类型与用例。"
            />
          ) : (
            <div className="space-y-2.5">
              {filteredResults.map((result) => {
                const expanded = expandedId === result.id;
                const simulated = isSimulatedResult(result);
                return (
                  <div
                    key={result.id}
                    id={`report-result-${result.id}`}
                    className={cn('console-card overflow-hidden', expanded && (result.status === 'FAILED' ? 'border-danger/40' : 'border-brand/40'))}
                  >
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
                            {result.testCase?.module ? <span>{result.testCase.module}</span> : null}
                            <span className="tabular-nums">耗时 {formatDuration(result.durationMs)}</span>
                            <span className="tabular-nums">得分 {formatNumber(result.score)}</span>
                            <span>{executorLabel(result)}</span>
                            {result.defects.length ? <span className="text-amber-300">已关联 {result.defects.length} 个缺陷</span> : null}
                          </span>
                        </span>
                      </button>
                      <div className="flex shrink-0 items-center gap-1.5 pl-6 sm:pl-0">
                        <Button size="sm" variant="ghost" onClick={() => setExpandedId(expanded ? null : result.id)}>
                          {expanded ? '收起' : '展开详情'}
                        </Button>
                        {!publicView && canWrite ? (
                          <Button size="sm" variant="danger-outline" onClick={() => handleDefect(result)}>
                            <Bug className="h-3.5 w-3.5" /> 提交缺陷
                          </Button>
                        ) : null}
                      </div>
                    </div>
                    {expanded ? <ReportResultDetails result={result} /> : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <aside className="min-w-0 space-y-4 xl:sticky xl:top-4 xl:self-start">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
              <CardTitle className="flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 text-red-300" /> 失败结果
              </CardTitle>
              <span className="rounded-full border border-danger/30 bg-danger/10 px-2 py-0.5 text-[11.5px] tabular-nums text-red-200">
                {failedResults.length} 条
              </span>
            </CardHeader>
            <CardContent>
              {failedResults.length === 0 ? (
                <p className="text-[12.5px] leading-relaxed text-muted">
                  本次任务没有失败结果。右侧会列出执行失败项，点击即可定位到对应日志与“提交缺陷”入口。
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
                        <div className="flex items-center justify-between gap-2 text-[11.5px]">
                          <span className="text-brand-cyan">{TEST_TYPE_LABELS[result.category] || result.category}</span>
                          <span className="tabular-nums text-slate-500">{formatDuration(result.durationMs)}</span>
                        </div>
                        <div className="mt-0.5 truncate text-[12.5px] font-medium text-ink">
                          {result.testCase?.title || '未关联用例'}
                        </div>
                        {result.errorMessage ? (
                          <div className="mt-0.5 line-clamp-2 text-[11.5px] leading-relaxed text-red-200/80">{result.errorMessage}</div>
                        ) : null}
                        <div className="mt-1 text-[11px] text-muted">
                          {result.defects.length ? <span className="text-amber-300">已关联 {result.defects.length} 个缺陷</span> : '尚未提交缺陷'}
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-1.5">
                <Bug className="h-4 w-4 text-red-300" /> 关联缺陷
              </CardTitle>
            </CardHeader>
            <CardContent>
              {allDefects.length === 0 ? (
                <p className="text-[12.5px] leading-relaxed text-muted">
                  暂无关联缺陷。在失败结果展开面板中点击“提交缺陷”，或在缺陷中心创建并关联。
                </p>
              ) : (
                <ul className="space-y-2">
                  {allDefects.map((defect) => (
                    <li key={defect.id} className="rounded-control border border-line bg-sidebar/60 px-3 py-2">
                      <div className="flex items-start justify-between gap-2">
                        {publicView ? (
                          <span className="text-[12.5px] font-medium text-ink">{defect.title}</span>
                        ) : (
                          <Link href={`/defects/${defect.id}`} className="text-[12.5px] font-medium text-ink hover:text-brand-cyan">
                            {defect.title}
                          </Link>
                        )}
                        <DefectStatusBadge status={defect.status} />
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted">
                        <span>{TEST_TYPE_LABELS[defect.category] || defect.category}</span>
                        <span className="truncate">{defect.caseTitle}</span>
                        {defect.externalKey ? <span className="text-brand-cyan">外部单号 {defect.externalKey}</span> : null}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle>执行器说明</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1.5 text-[12px] leading-relaxed text-muted">
              <p>
                真实执行 {summary.executors.real} 条（Web Playwright {summary.executors.webPlaywright}、Web HTTP 回退 {summary.executors.webFallback}、API HTTP {summary.executors.apiHttp}）。
              </p>
              <p className={summary.executors.simulated > 0 ? 'text-amber-300/90' : undefined}>
                模拟执行 {summary.executors.simulated} 条。未接入真实云真机 / 小程序 / 快应用引擎的平台通过模拟适配器生成演示结果，不代表真实设备性能。
              </p>
            </CardContent>
          </Card>
        </aside>
      </div>

      {!publicView ? (
        <DefectCreateDialog
          open={defectOpen}
          onOpenChange={setDefectOpen}
          projectId={report.projectId}
          source={defectSource}
          members={members}
          onCreated={() => {
            toast.success('缺陷已关联到本次报告');
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}
