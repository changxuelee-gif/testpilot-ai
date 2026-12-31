import type { Metadata } from 'next';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  Bug,
  CheckCircle2,
  ClipboardList,
  FileBarChart2,
  Gauge,
  Plus,
  ShieldAlert,
} from 'lucide-react';
import { prisma } from '@/lib/db/prisma';
import { requirePageAuth } from '@/lib/auth/context';
import { parseJson } from '@/lib/api/http';
import {
  CLOSED_DEFECT_STATUSES,
  PLATFORM_LABELS,
  PLATFORMS,
  SEVERITY_LABELS,
  TEST_TYPES,
  TEST_TYPE_LABELS,
} from '@/lib/constants';
import type { QualitySummary } from '@/lib/executors/scoring';
import { formatDateTime, formatNumber, formatRelative } from '@/lib/format';
import { TrendChart, CategoryScoreChart, type CategoryDatum, type TrendPoint } from '@/components/domain/charts';
import { SeverityBadge, TaskStatusBadge } from '@/components/domain/status-badge';
import { EmptyState } from '@/components/ui/states';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: '质量看板' };

const RANGES = [
  { value: '7', label: '近 7 天', days: 7 },
  { value: '30', label: '近 30 天', days: 30 },
  { value: '90', label: '近 90 天', days: 90 },
];

function MetricCard({
  label,
  value,
  suffix,
  hint,
  icon,
  accent,
}: {
  label: string;
  value: string;
  suffix?: string;
  hint: React.ReactNode;
  icon: React.ReactNode;
  accent?: string;
}) {
  return (
    <div className="console-card p-4">
      <div className="flex items-center justify-between">
        <span className="text-[12.5px] text-muted">{label}</span>
        <span className={cn('flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-hover text-muted', accent)}>{icon}</span>
      </div>
      <div className="mt-2.5 flex items-baseline gap-1.5">
        <span className={cn('text-[30px] font-semibold leading-none tracking-[-0.02em] tabular-nums', accent ? accent : 'text-ink')}>{value}</span>
        {suffix ? <span className="text-[13px] text-muted">{suffix}</span> : null}
      </div>
      <div className="mt-2.5 text-[12px] leading-relaxed text-muted">{hint}</div>
    </div>
  );
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: { projectId?: string; range?: string };
}) {
  const auth = await requirePageAuth();
  const projects = await prisma.project.findMany({
    where: { teamId: auth.teamId },
    select: { id: true, name: true, key: true, qualityThreshold: true, ciTokenPrefix: true },
    orderBy: { createdAt: 'asc' },
  });

  if (projects.length === 0) {
    return (
      <div className="space-y-4">
        <h1 className="page-title">质量看板</h1>
        <EmptyState
          icon={<FileBarChart2 className="h-5 w-5" />}
          title="还没有质量项目"
          description="创建第一个项目后，可一键载入内置示例应用、用例与历史报告，快速体验从 AI 生成用例到缺陷闭环的完整流程。"
          actionLabel="创建第一个项目"
          actionHref="/projects?create=1"
        />
      </div>
    );
  }

  const project = projects.find((item) => item.id === searchParams.projectId) || projects[0];
  const range = RANGES.find((item) => item.value === searchParams.range) || RANGES[1];
  const cutoff = new Date(Date.now() - range.days * 24 * 60 * 60 * 1000);

  const [reportsAll, recentTasks, executions, openDefects, highRiskDefects, apps, taskTotal] = await Promise.all([
    prisma.report.findMany({
      where: { projectId: project.id },
      orderBy: { createdAt: 'desc' },
      take: 24,
      select: { id: true, taskId: true, score: true, summaryJson: true, createdAt: true, task: { select: { name: true } } },
    }),
    prisma.testTask.findMany({
      where: { projectId: project.id },
      orderBy: { createdAt: 'desc' },
      take: 6,
      include: {
        application: { select: { id: true, name: true, platform: true } },
        reports: { select: { id: true, score: true }, orderBy: { createdAt: 'desc' }, take: 1 },
      },
    }),
    prisma.testTask.count({
      where: { projectId: project.id, createdAt: { gte: cutoff }, status: { in: ['COMPLETED', 'FAILED'] } },
    }),
    prisma.defect.count({ where: { projectId: project.id, status: { notIn: [...CLOSED_DEFECT_STATUSES] } } }),
    prisma.defect.findMany({
      where: {
        projectId: project.id,
        severity: { in: ['CRITICAL', 'HIGH'] },
        status: { notIn: [...CLOSED_DEFECT_STATUSES] },
      },
      orderBy: [{ severity: 'asc' }, { createdAt: 'desc' }],
      take: 4,
      select: { id: true, title: true, severity: true, status: true, externalKey: true, createdAt: true },
    }),
    prisma.application.findMany({ where: { projectId: project.id }, select: { platform: true } }),
    prisma.testTask.count({ where: { projectId: project.id } }),
  ]);

  const reportsInRange = reportsAll.filter((report) => report.createdAt >= cutoff);
  const latest = reportsInRange[0] || reportsAll[0] || null;
  const latestSummary = latest ? parseJson<Partial<QualitySummary>>(latest.summaryJson, {}) : {};
  const trendSource = (reportsInRange.length ? reportsInRange : reportsAll).slice().reverse();
  const trendPoints: TrendPoint[] = trendSource.map((report) => {
    const summary = parseJson<Partial<QualitySummary>>(report.summaryJson, {});
    return {
      label: new Intl.DateTimeFormat('zh-CN', { month: '2-digit', day: '2-digit' }).format(report.createdAt),
      score: Number(report.score.toFixed(1)),
      passRate: Number((summary.passRate ?? 0).toFixed(1)),
      date: report.createdAt.toISOString(),
    };
  });

  const categoryData: CategoryDatum[] = TEST_TYPES.map((type) => {
    const item = latestSummary.categoryScores?.[type];
    return {
      name: TEST_TYPE_LABELS[type],
      score: item ? Number(item.score.toFixed(1)) : 0,
      total: item?.total ?? 0,
      passed: item?.passed ?? 0,
    };
  }).filter((item) => item.total > 0);

  const platformCounts = PLATFORMS.map((platform) => ({
    platform,
    label: PLATFORM_LABELS[platform],
    count: apps.filter((app) => app.platform === platform).length,
  })).filter((item) => item.count > 0);
  const maxPlatformCount = Math.max(1, ...platformCounts.map((item) => item.count));

  const passRate = latestSummary.passRate ?? 0;
  const totalCases = latestSummary.total ?? 0;
  const passedCases = latestSummary.passed ?? 0;
  const criticalCount = latestSummary.criticalFailures?.length ?? 0;
  const gate = latestSummary.gate;
  const p95 = latestSummary.p95ResponseMs ?? 0;

  const scoreValue = latest ? latest.score.toFixed(1) : '—';
  const scoreColor = latest ? (latest.score >= 85 ? 'text-emerald-300' : latest.score >= 70 ? 'text-cyan-300' : 'text-amber-300') : 'text-ink';

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="text-[12px] text-brand-cyan">{project.name} · {project.key}</div>
          <h1 className="mt-1 text-[24px] font-semibold leading-tight tracking-[-0.01em] text-ink">质量看板</h1>
          <p className="mt-1 text-[13px] text-muted">
            聚合五类测试结果、质量评分与风险，数据来自真实任务执行与报告；模拟执行结果会明确标注。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-control border border-line bg-card p-0.5" role="tablist" aria-label="时间范围">
            {RANGES.map((item) => (
              <Link
                key={item.value}
                href={`/dashboard?projectId=${project.id}&range=${item.value}`}
                role="tab"
                aria-selected={item.value === range.value}
                className={cn(
                  'rounded-[6px] px-2.5 py-1.5 text-[12px] transition-colors',
                  item.value === range.value ? 'bg-brand/20 text-blue-100' : 'text-muted hover:text-ink',
                )}
              >
                {item.label}
              </Link>
            ))}
          </div>
          <Link href={`/reports?projectId=${project.id}`} className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }))}>
            <FileBarChart2 /> 报告
          </Link>
          <Link href={`/tasks/new?projectId=${project.id}`} className={cn(buttonVariants({ size: 'sm' }))}>
            <Plus /> 新建测试
          </Link>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="质量分"
          value={scoreValue}
          suffix={latest ? '/ 100' : undefined}
          icon={<Gauge className="h-4 w-4" />}
          accent={scoreColor}
          hint={
            latest ? (
              <span>
                门禁结果：{gate?.passed ? <span className="text-emerald-300">通过</span> : <span className="text-amber-300">阻断</span>}（阈值 {gate?.threshold ?? project.qualityThreshold}）
                <span className="block text-slate-500">最近报告 {formatDateTime(latest.createdAt)}</span>
              </span>
            ) : (
              '暂无报告，创建并执行测试任务后生成评分'
            )
          }
        />
        <MetricCard
          label="用例通过率"
          value={totalCases > 0 ? formatNumber(passRate) : '—'}
          suffix={totalCases > 0 ? '%' : undefined}
          icon={<CheckCircle2 className="h-4 w-4" />}
          accent="text-cyan-300"
          hint={
            totalCases > 0 ? (
              <span>
                通过 {passedCases} / 共 {totalCases} 条，失败 {latestSummary.failed ?? 0}，跳过 {latestSummary.skipped ?? 0}
                <span className="block text-slate-500">P95 响应 {formatNumber(p95)} ms</span>
              </span>
            ) : (
              '最近报告暂无结果数据'
            )
          }
        />
        <MetricCard
          label="执行次数"
          value={String(executions)}
          suffix="次"
          icon={<Activity className="h-4 w-4" />}
          hint={
            <span>
              {range.label}完成任务与失败任务
              <span className="block text-slate-500">历史累计任务 {taskTotal} 个</span>
            </span>
          }
        />
        <MetricCard
          label="未关闭缺陷"
          value={String(openDefects)}
          suffix="个"
          icon={<Bug className="h-4 w-4" />}
          accent={openDefects > 0 ? 'text-amber-300' : 'text-emerald-300'}
          hint={
            <span>
              致命/严重未关闭 {highRiskDefects.length} 个（最多显示 4 个）
              <span className="block text-slate-500">点击下方缺陷进入处理闭环</span>
            </span>
          }
        />
      </div>

      {!latest ? (
        <EmptyState
          icon={<Gauge className="h-5 w-5" />}
          title="还没有可分析的测试报告"
          description="从 AI 生成用例开始，创建包含五类测试的任务并执行，即可在这里看到质量趋势、平台分布与风险。"
          actionLabel="去创建测试任务"
          actionHref={`/tasks/new?projectId=${project.id}`}
        />
      ) : (
        <div className="grid gap-4 xl:grid-cols-3">
          <section className="console-card xl:col-span-2">
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
              <div>
                <h2 className="card-title">质量趋势</h2>
                <p className="mt-0.5 text-[12px] text-muted">按报告生成时间展示质量分与用例通过率（{range.label}）</p>
              </div>
              <span className="text-[11.5px] text-slate-500">共 {trendPoints.length} 个快照</span>
            </div>
            <div className="px-2 pb-4 pt-4 sm:px-4">
              <TrendChart data={trendPoints} />
            </div>
          </section>
          <section className="console-card">
            <div className="border-b border-line px-4 py-3">
              <h2 className="card-title">测试类型得分</h2>
              <p className="mt-0.5 text-[12px] text-muted">最近报告五类测试分类得分</p>
            </div>
            <div className="px-1 pb-4 pt-4 sm:px-3">
              {categoryData.length > 0 ? (
                <CategoryScoreChart data={categoryData} />
              ) : (
                <EmptyState title="暂无分类结果" description="最近报告中没有分类结果明细。" className="border-0 py-8" />
              )}
            </div>
          </section>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-12">
        <section className="console-card overflow-hidden lg:col-span-6">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <div>
              <h2 className="card-title">最近测试任务</h2>
              <p className="mt-0.5 text-[12px] text-muted">点击进入任务详情查看分步骤日志与结果</p>
            </div>
            <Link href={`/tasks?projectId=${project.id}`} className="link inline-flex items-center gap-1 text-[12.5px]">
              全部任务 <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {recentTasks.length === 0 ? (
            <div className="p-4">
              <EmptyState
                title="暂无测试任务"
                description="创建一个测试任务并执行，进度与结果会实时显示。"
                actionLabel="新建任务"
                actionHref={`/tasks/new?projectId=${project.id}`}
                className="py-8"
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="data-table min-w-[560px]">
                <thead>
                  <tr>
                    <th>任务</th>
                    <th>状态</th>
                    <th>质量分</th>
                    <th>创建时间</th>
                  </tr>
                </thead>
                <tbody>
                  {recentTasks.map((task) => {
                    const report = task.reports[0];
                    return (
                      <tr key={task.id}>
                        <td>
                          <Link href={`/tasks/${task.id}`} className="font-medium text-ink hover:text-blue-200">
                            {task.name}
                          </Link>
                          <div className="mt-0.5 text-[11.5px] text-muted">
                            {task.application?.name ?? '—'} · {task.application ? PLATFORM_LABELS[task.application.platform] || task.application.platform : '—'}
                          </div>
                        </td>
                        <td>
                          <TaskStatusBadge status={task.status} />
                        </td>
                        <td className="tabular-nums">
                          {report ? (
                            <Link href={`/reports/${report.id}`} className="font-medium text-blue-200 hover:text-cyan-200">
                              {report.score.toFixed(1)}
                            </Link>
                          ) : (
                            <span className="text-slate-500">—</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap text-[12px] text-muted">{formatRelative(task.createdAt)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="console-card lg:col-span-3">
          <div className="border-b border-line px-4 py-3">
            <h2 className="card-title">平台分布</h2>
            <p className="mt-0.5 text-[12px] text-muted">本项目应用按平台统计</p>
          </div>
          <div className="p-4">
            {platformCounts.length === 0 ? (
              <EmptyState title="暂无应用" description="添加应用后可查看平台分布。" actionLabel="添加应用" actionHref={`/apps?projectId=${project.id}`} className="border-0 py-6" />
            ) : (
              <ul className="space-y-3.5">
                {platformCounts.map((item) => (
                  <li key={item.platform}>
                    <div className="mb-1.5 flex items-center justify-between text-[12.5px]">
                      <span className="text-slate-300">{item.label}</span>
                      <span className="tabular-nums text-muted">{item.count} 个</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-hover" aria-hidden="true">
                      <div className="h-full rounded-full bg-gradient-to-r from-brand to-brand-cyan" style={{ width: `${(item.count / maxPlatformCount) * 100}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-4 border-t border-line pt-3 text-[11.5px] text-slate-500">
              项目 Token 前缀：<span className="font-mono text-slate-400">{project.ciTokenPrefix || '未生成'}…</span>
            </div>
          </div>
        </section>

        <section className="console-card lg:col-span-3">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <div>
              <h2 className="card-title">高风险缺陷</h2>
              <p className="mt-0.5 text-[12px] text-muted">致命 / 严重且未关闭</p>
            </div>
            <Link href={`/defects?projectId=${project.id}`} className="text-[12px] text-blue-300 hover:text-cyan-200">
              全部
            </Link>
          </div>
          <div className="p-4">
            {highRiskDefects.length === 0 ? (
              <div className="flex items-center gap-2 rounded-control border border-emerald-500/20 bg-emerald-500/[0.06] px-3 py-2.5 text-[12.5px] text-emerald-200">
                <ShieldAlert className="h-4 w-4 shrink-0" /> 当前没有未关闭的高风险缺陷
              </div>
            ) : (
              <ul className="space-y-2.5">
                {highRiskDefects.map((defect) => (
                  <li key={defect.id} className="rounded-control border border-line bg-card/60 p-3 transition-colors hover:border-brand/50">
                    <Link href={`/defects/${defect.id}`} className="block text-[12.5px] font-medium leading-snug text-ink hover:text-blue-200">
                      {defect.title}
                    </Link>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <SeverityBadge severity={defect.severity} />
                      {defect.externalKey ? <span className="text-[11px] text-muted">外部单号 {defect.externalKey}</span> : null}
                      <span className="ml-auto text-[11px] text-slate-500">{formatRelative(defect.createdAt)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-card border border-line bg-sidebar/60 px-4 py-3 text-[12px] text-muted">
        <span className="inline-flex items-center gap-1.5"><ClipboardList className="h-3.5 w-3.5 text-brand-cyan" /> 核心闭环：AI 生成用例 → 审核 → 创建任务 → 执行 → 报告 → 缺陷</span>
        <Link href={`/cases/new?projectId=${project.id}`} className="link">去生成用例</Link>
        <Link href={`/integrations?projectId=${project.id}`} className="link">配置 CI 与通知</Link>
      </div>
    </div>
  );
}
