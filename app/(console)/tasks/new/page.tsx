import type { Metadata } from 'next';
import Link from 'next/link';
import { prisma } from '@/lib/db/prisma';
import { requirePageAuth } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/rbac';
import { parseConfig } from '@/lib/app-config';
import { parseJson } from '@/lib/api/http';
import { AccessDenied } from '@/components/ui/states';
import { Breadcrumbs } from '@/components/domain/page-header';
import { TaskWizard, type WizardCase } from '@/components/domain/task-wizard';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: '新建测试任务' };

export default async function NewTaskPage({
  searchParams,
}: {
  searchParams: { projectId?: string; applicationId?: string; caseIds?: string };
}) {
  const auth = await requirePageAuth();
  if (!hasPermission(auth.role, 'task.write')) {
    return (
      <div className="space-y-4">
        <h1 className="page-title">新建测试任务</h1>
        <AccessDenied message="当前角色为只读成员，无法创建或执行测试任务。如需执行权限，请联系团队管理员调整角色。" />
        <Link href="/tasks" className="link text-[13px]">
          返回任务列表
        </Link>
      </div>
    );
  }

  const [projects, apps, caseRows] = await Promise.all([
    prisma.project.findMany({ where: { teamId: auth.teamId }, select: { id: true, name: true, key: true }, orderBy: { createdAt: 'asc' } }),
    prisma.application.findMany({
      where: { project: { teamId: auth.teamId } },
      select: { id: true, projectId: true, name: true, platform: true, baseUrl: true, configJson: true },
      orderBy: { name: 'asc' },
    }),
    prisma.testCase.findMany({
      where: { project: { teamId: auth.teamId }, status: { not: 'ARCHIVED' } },
      select: {
        id: true,
        projectId: true,
        applicationId: true,
        title: true,
        module: true,
        priority: true,
        type: true,
        source: true,
        stepsJson: true,
      },
      orderBy: [{ priority: 'asc' }, { updatedAt: 'desc' }],
    }),
  ]);

  if (projects.length === 0) {
    return (
      <div className="space-y-4">
        <h1 className="page-title">新建测试任务</h1>
        <div className="console-card p-6 text-[13px] text-muted">
          当前团队还没有项目。请先{' '}
          <Link href="/projects?create=1" className="link">
            创建项目
          </Link>{' '}
          并添加应用与用例。
        </div>
      </div>
    );
  }

  const projectId = projects.find((item) => item.id === searchParams.projectId)?.id || projects[0].id;
  const scopedApps = apps.filter((app) => app.projectId === projectId);
  const applicationId = scopedApps.find((app) => app.id === searchParams.applicationId)?.id || '';
  const rawCaseIds = (searchParams.caseIds || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  const validCaseIds = Array.from(new Set(rawCaseIds.filter((id) => caseRows.some((row) => row.id === id && row.projectId === projectId))));

  const cases: WizardCase[] = caseRows.map((row) => ({
    id: row.id,
    projectId: row.projectId,
    applicationId: row.applicationId,
    title: row.title,
    module: row.module,
    priority: row.priority,
    type: row.type,
    source: row.source,
    stepCount: parseJson<unknown[]>(row.stepsJson, []).length,
  }));

  return (
    <div className="space-y-4">
      <Breadcrumbs items={[{ label: '测试任务', href: '/tasks' }, { label: '新建任务' }]} />
      <div>
        <h1 className="text-[24px] font-semibold leading-tight tracking-[-0.01em] text-ink">新建测试任务</h1>
        <p className="mt-1 text-[13px] text-muted">三步完成配置：选择应用与用例 → 测试类型与执行策略 → 环境确认。</p>
      </div>
      <TaskWizard
        projects={projects}
        apps={apps.map((app) => ({
          id: app.id,
          projectId: app.projectId,
          name: app.name,
          platform: app.platform,
          baseUrl: app.baseUrl,
          allowLocal: Boolean(parseConfig(app.configJson).allowLocal),
        }))}
        cases={cases}
        initialProjectId={projectId}
        initialApplicationId={applicationId}
        initialCaseIds={validCaseIds}
      />
    </div>
  );
}
