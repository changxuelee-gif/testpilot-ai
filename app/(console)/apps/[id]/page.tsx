import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ListChecks, Plus, Sparkles } from 'lucide-react';
import { prisma } from '@/lib/db/prisma';
import { requirePageAuth } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/rbac';
import { parseConfig } from '@/lib/app-config';
import { formatDateTime, formatRelative } from '@/lib/format';
import { formatBytes } from '@/components/domain/app-utils';
import { AppDetailActions } from '@/components/domain/app-detail-actions';
import { Breadcrumbs } from '@/components/domain/page-header';
import { PlatformBadge, PriorityBadge, SimulatedBadge, SourceBadge, TaskStatusBadge } from '@/components/domain/status-badge';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const auth = await requirePageAuth();
  const app = await prisma.application.findFirst({
    where: { id: params.id, project: { teamId: auth.teamId } },
    select: { name: true, project: { select: { name: true } } },
  });
  return { title: app ? `${app.name}｜${app.project.name}` : '应用详情' };
}

export default async function AppDetailPage({ params }: { params: { id: string } }) {
  const auth = await requirePageAuth();
  const app = await prisma.application.findFirst({
    where: { id: params.id, project: { teamId: auth.teamId } },
    include: { project: { select: { id: true, name: true, key: true } }, _count: { select: { testCases: true, tasks: true } } },
  });
  if (!app) notFound();
  const config = parseConfig(app.configJson);
  const real = app.platform === 'WEB' || app.platform === 'API';

  const [cases, tasks, projects] = await Promise.all([
    prisma.testCase.findMany({
      where: { applicationId: app.id },
      orderBy: { updatedAt: 'desc' },
      take: 8,
      select: { id: true, title: true, module: true, priority: true, source: true, updatedAt: true },
    }),
    prisma.testTask.findMany({
      where: { applicationId: app.id },
      orderBy: { createdAt: 'desc' },
      take: 6,
      include: { reports: { orderBy: { createdAt: 'desc' }, take: 1, select: { id: true, score: true } } },
    }),
    prisma.project.findMany({ where: { teamId: auth.teamId }, select: { id: true, name: true, key: true }, orderBy: { createdAt: 'asc' } }),
  ]);

  const infoRows: Array<{ label: string; value: React.ReactNode }> = [
    { label: '目标 URL', value: app.baseUrl ? <span className="break-all font-mono text-[12.5px]">{app.baseUrl}</span> : '—' },
    { label: '包名 / 服务标识', value: app.packageName || '—' },
    { label: '安装包大小', value: formatBytes(app.packageSize) },
    { label: '安装包地址', value: app.packageUrl ? <span className="break-all font-mono text-[12.5px]">{app.packageUrl}</span> : '—' },
    { label: '代码仓库', value: app.repository ? <span className="break-all font-mono text-[12.5px]">{app.repository}</span> : '—' },
    { label: '本地目标授权', value: config.allowLocal ? '已允许（仅限演示/内网授权目标）' : '未允许' },
    { label: '创建时间', value: formatDateTime(app.createdAt) },
    { label: '更新时间', value: formatDateTime(app.updatedAt) },
  ];

  return (
    <div className="space-y-4">
      <Breadcrumbs items={[{ label: '应用管理', href: '/apps' }, { label: app.name }]} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[24px] font-semibold leading-tight tracking-[-0.01em] text-ink">{app.name}</h1>
            <PlatformBadge platform={app.platform} />
            <SimulatedBadge simulated={!real} />
          </div>
          <p className="mt-1 text-[13px] text-muted">
            所属项目{' '}
            <Link href={`/projects/${app.project.id}`} className="link">
              {app.project.name}
            </Link>{' '}
            · {app._count.testCases} 条用例 · {app._count.tasks} 个任务
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <AppDetailActions
            app={{
              id: app.id,
              projectId: app.projectId,
              name: app.name,
              platform: app.platform,
              baseUrl: app.baseUrl,
              packageUrl: app.packageUrl,
              packageName: app.packageName,
              packageSize: app.packageSize,
              repository: app.repository,
              requirementText: app.requirementText,
              allowLocal: Boolean(config.allowLocal),
              openapi: config.openapi ? { title: config.openapi.title, version: config.openapi.version, operationCount: config.openapi.operationCount } : null,
            }}
            projects={projects}
            canWrite={hasPermission(auth.role, 'asset.write')}
          />
          {hasPermission(auth.role, 'asset.write') ? (
            <Link
              href={`/cases/new?projectId=${app.projectId}&applicationId=${app.id}&mode=ai`}
              className={cn(buttonVariants({ variant: 'ai', size: 'sm' }))}
            >
              <Sparkles /> AI 生成用例
            </Link>
          ) : null}
          {hasPermission(auth.role, 'task.write') ? (
            <Link href={`/tasks/new?projectId=${app.projectId}&applicationId=${app.id}`} className={cn(buttonVariants({ size: 'sm' }))}>
              <Plus /> 发起测试
            </Link>
          ) : null}
        </div>
      </div>

      {!real ? (
        <div className="rounded-card border border-amber-500/30 bg-amber-500/[0.07] px-4 py-3 text-[12.5px] leading-relaxed text-amber-100">
          模拟执行说明：{app.platform === 'APP' ? 'APP' : app.platform === 'MINI_PROGRAM' ? '小程序' : '快应用'}平台当前未接入真实设备/运行时，
          测试任务会由本地模拟适配器生成演示结果，并在任务结果与报告中明确标注「模拟执行」，不会展示虚假真机数据。真实 Appium / 小程序 / 快应用适配器为后续扩展点。
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[1.2fr_1fr]">
        <section className="console-card">
          <div className="border-b border-line px-4 py-3">
            <h2 className="section-title">应用配置</h2>
          </div>
          <dl className="grid gap-x-6 gap-y-3 p-4 sm:grid-cols-2">
            {infoRows.map((row) => (
              <div key={row.label} className="min-w-0">
                <dt className="text-[11.5px] text-muted">{row.label}</dt>
                <dd className="mt-0.5 break-words text-[13px] text-slate-200">{row.value}</dd>
              </div>
            ))}
          </dl>
          <div className="border-t border-line px-4 py-3">
            <div className="text-[11.5px] text-muted">需求说明</div>
            <p className="mt-1 whitespace-pre-wrap text-[13px] leading-relaxed text-slate-200">{app.requirementText || '未填写需求说明，可编辑应用补充后用于 AI 生成用例。'}</p>
          </div>
        </section>

        <section className="console-card">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="section-title">OpenAPI 解析结果</h2>
            {config.openapi ? <span className="text-[11.5px] text-muted">{config.openapi.source === 'url' ? '来自 URL' : '来自文本'}</span> : null}
          </div>
          {config.openapi ? (
            <div className="p-4">
              <div className="text-[13px] font-medium text-ink">
                {config.openapi.title || '未命名文档'} <span className="text-muted">v{config.openapi.version || '1.0'}</span>
              </div>
              <div className="mt-1 text-[12px] text-muted">
                共解析 {config.openapi.operationCount} 个操作 · {formatDateTime(config.openapi.parsedAt)}
              </div>
              {typeof config.openapi.pathCount === 'number' ? (
                <div className="mt-2 text-[12px] text-muted">共 {config.openapi.pathCount} 个路径</div>
              ) : null}
              <div className="mt-3 max-h-[300px] overflow-auto rounded-control border border-line">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>方法</th>
                      <th>路径</th>
                      <th>摘要</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(config.openapi.operations || []).map((op, index) => (
                      <tr key={`${op.method}-${op.path}-${index}`}>
                        <td className="font-mono text-[11.5px] uppercase text-cyan-300">{op.method}</td>
                        <td className="font-mono text-[12px]">{op.path}</td>
                        <td className="text-[12px] text-muted">{op.summary || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="p-5 text-[13px] leading-relaxed text-muted">
              尚未解析 OpenAPI 文档。编辑应用时填写 OpenAPI URL 或粘贴 JSON/YAML 内容，即可保存操作摘要并用于 API 用例生成与接口断言测试。
            </div>
          )}
        </section>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="console-card">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="section-title">最近用例</h2>
            <Link href={`/cases?projectId=${app.projectId}&applicationId=${app.id}`} className="link text-[12.5px]">
              全部用例
            </Link>
          </div>
          {cases.length === 0 ? (
            <div className="p-5 text-[13px] text-muted">
              暂无用例。可使用 AI 根据需求说明生成草案，或{' '}
              <Link href={`/cases/new?projectId=${app.projectId}&applicationId=${app.id}`} className="link">
                手工创建用例
              </Link>
              。
            </div>
          ) : (
            <ul className="divide-y divide-line/70">
              {cases.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <div className="min-w-0">
                    <Link href={`/cases/${item.id}`} className="block truncate text-[13px] font-medium text-ink hover:text-blue-200">
                      {item.title}
                    </Link>
                    <div className="mt-1 flex items-center gap-1.5 text-[11.5px] text-muted">
                      <PriorityBadge priority={item.priority} />
                      <SourceBadge source={item.source} />
                      <span>{item.module}</span>
                    </div>
                  </div>
                  <span className="shrink-0 text-[11.5px] text-muted">{formatRelative(item.updatedAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="console-card">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="section-title">最近测试任务</h2>
            <Link href={`/tasks?projectId=${app.projectId}&applicationId=${app.id}`} className="link text-[12.5px]">
              全部任务
            </Link>
          </div>
          {tasks.length === 0 ? (
            <div className="flex flex-col items-start gap-2 p-5 text-[13px] text-muted">
              <span className="flex items-center gap-1.5">
                <ListChecks className="h-4 w-4" /> 尚未针对此应用执行测试。
              </span>
            </div>
          ) : (
            <ul className="divide-y divide-line/70">
              {tasks.map((task) => (
                <li key={task.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <div className="min-w-0">
                    <Link href={`/tasks/${task.id}`} className="block truncate text-[13px] font-medium text-ink hover:text-blue-200">
                      {task.name}
                    </Link>
                    <div className="mt-1 flex items-center gap-1.5 text-[11.5px] text-muted">
                      <TaskStatusBadge status={task.status} />
                      <span>{formatDateTime(task.createdAt)}</span>
                    </div>
                  </div>
                  {task.reports[0] ? (
                    <Link href={`/reports/${task.reports[0].id}`} className="shrink-0 text-[13px] font-semibold text-blue-200 tabular hover:text-cyan-200">
                      {task.reports[0].score.toFixed(1)} 分
                    </Link>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
