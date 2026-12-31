import type { Metadata } from 'next';
import { prisma } from '@/lib/db/prisma';
import { requirePageAuth } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/rbac';
import { parseJson } from '@/lib/api/http';
import type { TestType } from '@/lib/constants';
import { Pagination } from '@/components/domain/page-header';
import { TasksList, type TaskFilters, type TaskListItem } from '@/components/domain/tasks-list';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: '测试任务' };

export default async function TasksPage({ searchParams }: { searchParams: Partial<Record<string, string>> }) {
  const auth = await requirePageAuth();
  const filters: TaskFilters = {
    projectId: searchParams.projectId || '',
    applicationId: searchParams.applicationId || '',
    status: searchParams.status || '',
    q: searchParams.q?.trim() || '',
  };

  const projectIds = (await prisma.project.findMany({ where: { teamId: auth.teamId }, select: { id: true } })).map((item) => item.id);
  const scopedProjectId = filters.projectId && projectIds.includes(filters.projectId) ? filters.projectId : '';
  const page = Math.max(1, Number(searchParams.page || 1) || 1);
  const pageSize = 20;

  const where = {
    project: { teamId: auth.teamId },
    ...(scopedProjectId ? { projectId: scopedProjectId } : {}),
    ...(filters.applicationId ? { applicationId: filters.applicationId } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.q ? { name: { contains: filters.q } } : {}),
  };

  const [rows, total, projects, apps] = await Promise.all([
    prisma.testTask.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        project: { select: { id: true, name: true, key: true } },
        application: { select: { id: true, name: true, platform: true } },
        creator: { select: { id: true, name: true } },
        reports: { orderBy: { createdAt: 'desc' }, take: 1, select: { id: true, score: true } },
        _count: { select: { results: true } },
      },
    }),
    prisma.testTask.count({ where }),
    prisma.project.findMany({ where: { teamId: auth.teamId }, select: { id: true, name: true, key: true }, orderBy: { createdAt: 'asc' } }),
    prisma.application.findMany({ where: { project: { teamId: auth.teamId } }, select: { id: true, name: true, projectId: true }, orderBy: { name: 'asc' } }),
  ]);

  const tasks: TaskListItem[] = rows.map((task) => {
    const summary = parseJson<{
      passRate?: number;
      gate?: { passed: boolean };
      executors?: { real?: number; simulated?: number };
      total?: number;
      failed?: number;
      cancelled?: boolean;
      error?: string;
    }>(task.summaryJson, {});
    return {
      id: task.id,
      name: task.name,
      status: task.status,
      progress: task.progress,
      types: parseJson<TestType[]>(task.typesJson, []),
      executionMode: task.executionMode,
      environment: task.environment,
      browser: task.browser,
      scheduledAt: task.scheduledAt ? task.scheduledAt.toISOString() : null,
      createdAt: task.createdAt.toISOString(),
      project: task.project,
      application: task.application,
      creator: task.creator,
      report: task.reports[0] ? { id: task.reports[0].id, score: task.reports[0].score } : null,
      counts: task._count,
      summary: {
        failed: summary.failed ?? 0,
        total: summary.total ?? 0,
        gatePassed: summary.gate?.passed ?? null,
        realExecutions: summary.executors?.real ?? 0,
        simulatedExecutions: summary.executors?.simulated ?? 0,
        cancelled: Boolean(summary.cancelled),
        error: summary.error ?? null,
      },
    };
  });

  const effectiveFilters: TaskFilters = { ...filters, projectId: scopedProjectId };

  return (
    <div>
      <TasksList
        initialTasks={tasks}
        projects={projects}
        apps={apps}
        filters={effectiveFilters}
        canWrite={hasPermission(auth.role, 'task.write')}
      />
      {total > pageSize || Object.values(effectiveFilters).some(Boolean) ? (
        <div className="console-card mt-4">
          <Pagination
            page={page}
            pageSize={pageSize}
            total={total}
            basePath="/tasks"
            searchParams={{
              projectId: effectiveFilters.projectId || undefined,
              applicationId: effectiveFilters.applicationId || undefined,
              status: effectiveFilters.status || undefined,
              q: effectiveFilters.q || undefined,
            }}
          />
        </div>
      ) : null}
    </div>
  );
}
