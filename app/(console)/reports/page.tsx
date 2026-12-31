import type { Metadata } from 'next';
import Link from 'next/link';
import { Download, FileBarChart2, ShieldAlert, ShieldCheck } from 'lucide-react';
import { prisma } from '@/lib/db/prisma';
import { requirePageAuth } from '@/lib/auth/context';
import { parseJson, getPagination } from '@/lib/api/http';
import type { QualitySummary } from '@/lib/executors/scoring';
import { formatDateTime, formatNumber, scoreTone } from '@/lib/format';
import { cn } from '@/lib/utils';
import { buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/states';
import { PageHeader, Pagination } from '@/components/domain/page-header';
import { PlatformBadge, TestTypeBadge } from '@/components/domain/status-badge';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: '测试报告' };

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: { projectId?: string; page?: string };
}) {
  const auth = await requirePageAuth();
  const { page, pageSize, skip, take } = getPagination(
    new Request(`http://local/reports?page=${searchParams.page || 1}&pageSize=15`),
    { page: 1, pageSize: 15 },
  );
  const projectId =
    searchParams.projectId &&
    (await prisma.project.findFirst({ where: { id: searchParams.projectId, teamId: auth.teamId }, select: { id: true } }))?.id;

  const where = {
    project: { teamId: auth.teamId },
    ...(projectId ? { projectId } : {}),
  };

  const [rows, total, projects, stats] = await Promise.all([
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
            application: { select: { name: true, platform: true } },
          },
        },
      },
    }),
    prisma.report.count({ where }),
    prisma.project.findMany({ where: { teamId: auth.teamId }, select: { id: true, name: true, key: true }, orderBy: { createdAt: 'asc' } }),
    prisma.report.findMany({
      where: { project: { teamId: auth.teamId }, ...(projectId ? { projectId } : {}) },
      select: { score: true, summaryJson: true },
    }),
  ]);

  const avgScore = stats.length ? stats.reduce((sum, item) => sum + item.score, 0) / stats.length : null;
  const gatePassed = stats.filter((item) => parseJson<Partial<QualitySummary>>(item.summaryJson, {}).gate?.passed).length;
  const totalCases = stats.reduce((sum, item) => sum + (parseJson<Partial<QualitySummary>>(item.summaryJson, {}).total ?? 0), 0);

  return (
    <div>
      <PageHeader
        title="测试报告"
        description="报告数据全部来自任务执行结果：质量评分、五类测试分类、P95 响应、失败详情与关联缺陷。支持导出 HTML/JSON 与公开只读分享。"
        actions={
          <Link href={projectId ? `/tasks/new?projectId=${projectId}` : '/tasks/new'} className={cn(buttonVariants({ size: 'sm' }))}>
            新建测试任务
          </Link>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="console-card p-4">
          <div className="text-[12.5px] text-muted">报告总数</div>
          <div className="mt-1.5 text-[26px] font-semibold leading-none tabular-nums text-ink">{stats.length}</div>
        </div>
        <div className="console-card p-4">
          <div className="text-[12.5px] text-muted">平均质量分</div>
          <div className="mt-1.5 text-[26px] font-semibold leading-none tabular-nums text-cyan-300">
            {avgScore === null ? '—' : formatNumber(avgScore)}
          </div>
        </div>
        <div className="console-card p-4">
          <div className="text-[12.5px] text-muted">门禁通过报告</div>
          <div className="mt-1.5 text-[26px] font-semibold leading-none tabular-nums text-emerald-300">
            {gatePassed}
            <span className="ml-1 text-[13px] font-normal text-muted">/ {stats.length}</span>
          </div>
        </div>
        <div className="console-card p-4">
          <div className="text-[12.5px] text-muted">累计覆盖结果</div>
          <div className="mt-1.5 text-[26px] font-semibold leading-none tabular-nums text-ink">{totalCases}</div>
        </div>
      </div>

      <form method="get" className="mb-3 flex flex-wrap items-center gap-2">
        <label htmlFor="report-project-filter" className="text-[12.5px] text-muted">
          项目
        </label>
        <select
          id="report-project-filter"
          name="projectId"
          defaultValue={projectId || ''}
          className="console-input h-9 w-auto min-w-[180px] text-[12.5px]"
        >
          <option value="">全部项目</option>
          {projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}（{project.key}）
            </option>
          ))}
        </select>
        <button type="submit" className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }))}>
          筛选
        </button>
        {projectId ? (
          <Link href="/reports" className="text-[12.5px] text-muted hover:text-ink">
            清除筛选
          </Link>
        ) : null}
      </form>

      {rows.length === 0 ? (
        <EmptyState
          icon={<FileBarChart2 className="h-5 w-5" />}
          title="暂无测试报告"
          description="创建并执行一个测试任务后，系统会自动聚合五类测试结果并生成质量报告；也可以载入内置示例项目快速查看完整报告。"
          actionLabel="新建测试任务"
          actionHref={projectId ? `/tasks/new?projectId=${projectId}` : '/tasks/new'}
        />
      ) : (
        <div className="console-card overflow-hidden">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>报告 / 任务</th>
                  <th>项目</th>
                  <th>应用</th>
                  <th>质量分</th>
                  <th>门禁</th>
                  <th>通过 / 失败</th>
                  <th>真实 / 模拟</th>
                  <th>生成时间</th>
                  <th className="text-right">操作</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((report) => {
                  const summary = parseJson<Partial<QualitySummary>>(report.summaryJson, {});
                  const tone = scoreTone(report.score);
                  return (
                    <tr key={report.id}>
                      <td className="max-w-[280px]">
                        <Link href={`/reports/${report.id}`} className="block truncate font-medium text-ink hover:text-brand-cyan">
                          {report.task.name}
                        </Link>
                        <div className="mt-0.5 flex flex-wrap gap-1">
                          {(summary.categoryScores ? Object.keys(summary.categoryScores) : []).slice(0, 5).map((type) => (
                            <TestTypeBadge key={type} type={type} />
                          ))}
                        </div>
                      </td>
                      <td className="whitespace-nowrap">
                        <Link href={`/projects/${report.project.id}`} className="text-muted hover:text-ink">
                          {report.project.name}
                        </Link>
                      </td>
                      <td>
                        <div className="flex items-center gap-1.5 whitespace-nowrap text-slate-200">
                          {report.task.application?.name || '—'}
                          {report.task.application?.platform ? <PlatformBadge platform={report.task.application.platform} /> : null}
                        </div>
                      </td>
                      <td>
                        <span
                          className={cn(
                            'text-[16px] font-semibold tabular-nums',
                            tone === 'good' ? 'text-emerald-300' : tone === 'warn' ? 'text-amber-300' : 'text-red-300',
                          )}
                        >
                          {formatNumber(report.score)}
                        </span>
                      </td>
                      <td>
                        {summary.gate?.passed ? (
                          <span className="inline-flex items-center gap-1 text-[12px] text-emerald-300">
                            <ShieldCheck className="h-3.5 w-3.5" /> 通过
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[12px] text-amber-300">
                            <ShieldAlert className="h-3.5 w-3.5" /> 阻断（{summary.gate?.threshold ?? '—'}）
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap tabular-nums text-slate-200">
                        <span className="text-emerald-300">{summary.passed ?? 0}</span>
                        <span className="text-muted"> / </span>
                        <span className="text-red-300">{summary.failed ?? 0}</span>
                        {summary.skipped ? <span className="text-muted"> · 跳过 {summary.skipped}</span> : null}
                      </td>
                      <td className="whitespace-nowrap tabular-nums">
                        <span className="text-cyan-300">{summary.executors?.real ?? 0}</span>
                        <span className="text-muted"> / </span>
                        <span className="text-amber-300">{summary.executors?.simulated ?? 0}</span>
                      </td>
                      <td className="whitespace-nowrap text-[12.5px] text-muted">{formatDateTime(report.createdAt)}</td>
                      <td>
                        <div className="flex items-center justify-end gap-1.5">
                          <Link href={`/reports/${report.id}`} className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }))}>
                            查看
                          </Link>
                          <a
                            href={`/api/reports/${report.id}/export?format=html`}
                            className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }))}
                            title="导出 HTML"
                            download
                          >
                            <Download className="h-3.5 w-3.5" />
                          </a>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination
            page={page}
            pageSize={pageSize}
            total={total}
            basePath="/reports"
            searchParams={{ projectId: searchParams.projectId, page: searchParams.page }}
          />
        </div>
      )}
    </div>
  );
}
