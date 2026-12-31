import type { Metadata } from 'next';
import { prisma } from '@/lib/db/prisma';
import { requirePageAuth } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/rbac';
import { parseJson } from '@/lib/api/http';
import { Pagination } from '@/components/domain/page-header';
import { CasesView, type CaseFilters, type CaseRow } from '@/components/domain/cases-view';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: '测试用例' };

export default async function CasesPage({
  searchParams,
}: {
  searchParams: Partial<Record<string, string>>;
}) {
  const auth = await requirePageAuth();
  const filters: CaseFilters = {
    projectId: searchParams.projectId || '',
    applicationId: searchParams.applicationId || '',
    module: searchParams.module || '',
    tag: searchParams.tag || '',
    priority: searchParams.priority || '',
    type: searchParams.type || '',
    source: searchParams.source || '',
    q: searchParams.q?.trim() || '',
  };

  const teamProjectIds = (await prisma.project.findMany({ where: { teamId: auth.teamId }, select: { id: true } })).map((item) => item.id);
  const scopedProjectId = filters.projectId && teamProjectIds.includes(filters.projectId) ? filters.projectId : '';
  const page = Math.max(1, Number(searchParams.page || 1) || 1);
  const pageSize = 20;

  const where = {
    project: { teamId: auth.teamId },
    ...(scopedProjectId ? { projectId: scopedProjectId } : {}),
    ...(filters.applicationId ? { applicationId: filters.applicationId } : {}),
    ...(filters.module ? { module: filters.module } : {}),
    ...(filters.priority ? { priority: filters.priority } : {}),
    ...(filters.type ? { type: filters.type } : {}),
    ...(filters.source ? { source: filters.source } : {}),
    ...(filters.tag ? { tagsJson: { contains: `"${filters.tag.replace(/"/g, '')}"` } } : {}),
    ...(filters.q ? { OR: [{ title: { contains: filters.q } }, { module: { contains: filters.q } }] } : {}),
  };

  const [rows, total, projects, apps, moduleRows] = await Promise.all([
    prisma.testCase.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        application: { select: { id: true, name: true, platform: true } },
        project: { select: { id: true, name: true, key: true } },
        _count: { select: { results: true } },
      },
    }),
    prisma.testCase.count({ where }),
    prisma.project.findMany({ where: { teamId: auth.teamId }, select: { id: true, name: true, key: true }, orderBy: { createdAt: 'asc' } }),
    prisma.application.findMany({
      where: { project: { teamId: auth.teamId } },
      select: { id: true, name: true, platform: true, projectId: true },
      orderBy: { name: 'asc' },
    }),
    prisma.testCase.findMany({ where: { project: { teamId: auth.teamId } }, select: { module: true }, distinct: ['module'], orderBy: { module: 'asc' } }),
  ]);

  const cases: CaseRow[] = rows.map((item) => ({
    id: item.id,
    title: item.title,
    module: item.module,
    priority: item.priority,
    type: item.type,
    source: item.source,
    stepCount: parseJson<unknown[]>(item.stepsJson, []).length,
    tags: parseJson<string[]>(item.tagsJson, []),
    status: item.status,
    version: item.version,
    project: item.project,
    application: item.application,
    resultCount: item._count.results,
    updatedAt: item.updatedAt.toISOString(),
  }));

  const effectiveFilters: CaseFilters = { ...filters, projectId: scopedProjectId };
  const filterActive = Object.values(effectiveFilters).some((value) => Boolean(value));

  return (
    <div>
      <CasesView
        initialCases={cases}
        projects={projects}
        apps={apps}
        modules={moduleRows.map((row) => row.module)}
        filters={effectiveFilters}
        canWrite={hasPermission(auth.role, 'asset.write')}
      />
      {filterActive || total > pageSize ? (
        <div className="console-card mt-4">
          <Pagination
            page={page}
            pageSize={pageSize}
            total={total}
            basePath="/cases"
            searchParams={{
              projectId: effectiveFilters.projectId || undefined,
              applicationId: effectiveFilters.applicationId || undefined,
              module: effectiveFilters.module || undefined,
              tag: effectiveFilters.tag || undefined,
              priority: effectiveFilters.priority || undefined,
              type: effectiveFilters.type || undefined,
              source: effectiveFilters.source || undefined,
              q: effectiveFilters.q || undefined,
            }}
          />
        </div>
      ) : null}
    </div>
  );
}
