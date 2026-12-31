import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Bug, FileBarChart2, Gauge, ListChecks, Plus } from 'lucide-react';
import { prisma } from '@/lib/db/prisma';
import { requirePageAuth } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/rbac';
import { CLOSED_DEFECT_STATUSES } from '@/lib/constants';
import { formatDateTime, formatNumber, formatRelative } from '@/lib/format';
import { parseJson } from '@/lib/api/http';
import { Breadcrumbs } from '@/components/domain/page-header';
import { ProjectOverviewActions } from '@/components/domain/project-overview-actions';
import { PlatformBadge, SeverityBadge, TaskStatusBadge } from '@/components/domain/status-badge';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const auth = await requirePageAuth();
  const project = await prisma.project.findFirst({ where: { id: params.id, teamId: auth.teamId }, select: { name: true } });
  return { title: project ? `项目概览｜${project.name}` : '项目概览' };
}

export default async function ProjectOverviewPage({ params }: { params: { id: string } }) {
  const auth = await requirePageAuth();
  const project = await prisma.project.findFirst({ where: { id: params.id, teamId: auth.teamId } });
  if (!project) notFound();

  const [apps, cases, tasks, reports, openDefects, defectTotal, highRiskDefects] = await Promise.all([
    prisma.application.findMany({
      where: { projectId: project.id },
      orderBy: { updatedAt: 'desc' },
      include: { _count: { select: { testCases: true, tasks: true } } },
    }),
    prisma.testCase.count({ where: { projectId: project.id } }),
    prisma.testTask.findMany({
      where: { projectId: project.id },
      orderBy: { createdAt: 'desc' },
      take: 5,
      include: { application: { select: { name: true, platform: true } }, reports: { orderBy: { createdAt: 'desc' }, take: 1, select: { id: true, score: true } } },
    }),
    prisma.report.findMany({
      where: { projectId: project.id },
      orderBy: { createdAt: 'desc' },
      take: 5,
      include: { task: { select: { name: true } } },
    }),
    prisma.defect.count({ where: { projectId: project.id, status: { notIn: [...CLOSED_DEFECT_STATUSES] } } }),
    prisma.defect.count({ where: { projectId: project.id } }),
    prisma.defect.findMany({
      where: { projectId: project.id, status: { notIn: [...CLOSED_DEFECT_STATUSES] } },
      orderBy: { createdAt: 'desc' },
      take: 4,
      select: { id: true, title: true, severity: true, status: true, createdAt: true },
    }),
  ]);
  const latest = reports[0] ?? null;

  const metrics = [
    { label: '应用资产', value: apps.length, icon: <Gauge className="h-4 w-4" />, hint: '覆盖多端平台' },
    { label: '测试用例', value: cases, icon: <ListChecks className="h-4 w-4" />, hint: 'AI / 手工 / 导入' },
    {
      label: '最新质量分',
      value: latest ? formatNumber(latest.score) : '—',
      icon: <FileBarChart2 className="h-4 w-4" />,
      hint: latest ? `门槛 ${project.qualityThreshold}` : '尚无报告',
    },
    { label: '未关闭缺陷', value: openDefects, icon: <Bug className="h-4 w-4" />, hint: `累计 ${defectTotal} 个` },
  ];

  return (
    <div className="space-y-4">
      <Breadcrumbs items={[{ label: '项目', href: '/projects' }, { label: project.name }]} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-[12px] font-medium tracking-[0.04em] text-brand-cyan">
            {project.key} · 质量门禁 {project.qualityThreshold}
          </div>
          <h1 className="mt-1 text-[24px] font-semibold leading-tight tracking-[-0.01em] text-ink">{project.name}</h1>
          <p className="mt-1 max-w-2xl text-[13px] text-muted">{project.description || '暂无项目说明'}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ProjectOverviewActions
            project={{ id: project.id, name: project.name, description: project.description, qualityThreshold: project.qualityThreshold }}
            canEdit={hasPermission(auth.role, 'asset.write')}
            canDelete={hasPermission(auth.role, 'project.delete')}
          />
          <Link href={`/tasks/new?projectId=${project.id}`} className={cn(buttonVariants({ size: 'sm' }))}>
            <Plus /> 新建测试
          </Link>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => (
          <div key={metric.label} className="console-card p-4">
            <div className="flex items-center justify-between text-[12.5px] text-muted">
              {metric.label}
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-hover text-muted">{metric.icon}</span>
            </div>
            <div className="mt-2 text-[28px] font-semibold leading-none tracking-[-0.02em] text-ink tabular">{metric.value}</div>
            <div className="mt-2 text-[12px] text-muted">{metric.hint}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.35fr_1fr]">
        <section className="console-card">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="section-title">应用资产</h2>
            <Link href={`/apps?projectId=${project.id}`} className="link text-[12.5px]">
              管理应用
            </Link>
          </div>
          {apps.length === 0 ? (
            <div className="p-5 text-[13px] text-muted">
              尚未添加应用。前往{' '}
              <Link href={`/apps?projectId=${project.id}`} className="link">
                应用管理
              </Link>{' '}
              添加 Web、APP、小程序、快应用或 API 资产，或点击右上方「载入示例资产」。
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>应用</th>
                    <th>平台</th>
                    <th>用例</th>
                    <th>任务</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {apps.map((app) => (
                    <tr key={app.id}>
                      <td>
                        <Link href={`/apps/${app.id}`} className="font-medium text-ink hover:text-blue-200">
                          {app.name}
                        </Link>
                        <div className="max-w-[280px] truncate text-[11.5px] text-muted">{app.baseUrl || app.packageName || '未配置目标地址'}</div>
                      </td>
                      <td>
                        <PlatformBadge platform={app.platform} />
                      </td>
                      <td className="tabular">{app._count.testCases}</td>
                      <td className="tabular">{app._count.tasks}</td>
                      <td>
                        <Link href={`/tasks/new?projectId=${project.id}&applicationId=${app.id}`} className="link text-[12.5px]">
                          发起测试
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <div className="space-y-4">
          <section className="console-card">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <h2 className="section-title">最近任务</h2>
              <Link href={`/tasks?projectId=${project.id}`} className="link text-[12.5px]">
                全部任务
              </Link>
            </div>
            {tasks.length === 0 ? (
              <div className="p-5 text-[13px] text-muted">暂无任务，点击「新建测试」发起首次执行。</div>
            ) : (
              <ul className="divide-y divide-line/70">
                {tasks.map((task) => (
                  <li key={task.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <div className="min-w-0">
                      <Link href={`/tasks/${task.id}`} className="block truncate text-[13px] font-medium text-ink hover:text-blue-200">
                        {task.name}
                      </Link>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted">
                        <TaskStatusBadge status={task.status} />
                        <span>{task.application?.name ?? '—'}</span>
                        <span>· {formatRelative(task.createdAt)}</span>
                      </div>
                    </div>
                    {task.reports[0] ? (
                      <Link href={`/reports/${task.reports[0].id}`} className="shrink-0 text-[14px] font-semibold text-blue-200 tabular hover:text-cyan-200">
                        {formatNumber(task.reports[0].score)}
                      </Link>
                    ) : (
                      <span className="shrink-0 text-[12px] text-slate-500">—</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="console-card">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <h2 className="section-title">高风险缺陷</h2>
              <Link href={`/defects?projectId=${project.id}`} className="link text-[12.5px]">
                缺陷列表
              </Link>
            </div>
            {highRiskDefects.length === 0 ? (
              <div className="p-5 text-[13px] text-muted">当前没有未关闭缺陷。</div>
            ) : (
              <ul className="divide-y divide-line/70">
                {highRiskDefects.map((defect) => (
                  <li key={defect.id} className="px-4 py-2.5">
                    <Link href={`/defects/${defect.id}`} className="block truncate text-[13px] font-medium text-ink hover:text-blue-200">
                      {defect.title}
                    </Link>
                    <div className="mt-1 flex items-center gap-2 text-[11.5px] text-muted">
                      <SeverityBadge severity={defect.severity} />
                      <span>{formatDateTime(defect.createdAt)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      <section className="console-card">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="section-title">历史报告</h2>
          <Link href={`/reports?projectId=${project.id}`} className="link text-[12.5px]">
            全部报告
          </Link>
        </div>
        {reports.length === 0 ? (
          <div className="p-5 text-[13px] text-muted">
            暂无报告。执行一次测试任务后会自动生成质量报告。
            {tasks[0]?.application ? '' : ''}
          </div>
        ) : (
          <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
            {reports.map((report) => {
              const summary = parseJson<{ passRate?: number; gate?: { passed: boolean; threshold?: number } }>(report.summaryJson, {});
              return (
                <Link
                  key={report.id}
                  href={`/reports/${report.id}`}
                  className="group rounded-card border border-line bg-canvas/50 p-3.5 transition-colors hover:border-brand/50 hover:bg-hover/60"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-medium text-ink group-hover:text-blue-200">{report.task.name}</div>
                      <div className="mt-0.5 text-[11.5px] text-muted">{formatDateTime(report.createdAt)}</div>
                    </div>
                    <span
                      className={cn(
                        'shrink-0 rounded-full border px-2 py-0.5 text-[11px]',
                        summary.gate?.passed
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                          : 'border-amber-500/30 bg-amber-500/10 text-amber-200',
                      )}
                    >
                      {summary.gate?.passed ? '门禁通过' : '门禁阻断'}
                    </span>
                  </div>
                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="text-[24px] font-semibold text-ink tabular">{formatNumber(report.score)}</span>
                    <span className="text-[11.5px] text-muted">质量分 · 通过率 {formatNumber(summary.passRate ?? 0)}%</span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
