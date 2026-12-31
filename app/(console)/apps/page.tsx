import type { Metadata } from 'next';
import { prisma } from '@/lib/db/prisma';
import { requirePageAuth } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/rbac';
import { parseConfig } from '@/lib/app-config';
import { getPagination } from '@/lib/api/http';
import { Pagination } from '@/components/domain/page-header';
import { AppsView, type AppListItem } from '@/components/domain/apps-view';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: '应用管理' };

export default async function AppsPage({
  searchParams,
}: {
  searchParams: { projectId?: string; platform?: string; q?: string; page?: string };
}) {
  const auth = await requirePageAuth();
  const { page, pageSize, skip, take } = getPagination(
    new Request(`http://local/apps?page=${searchParams.page || 1}&pageSize=20`),
    { page: 1, pageSize: 20 },
  );
  const projectId = searchParams.projectId && (await prisma.project.findFirst({ where: { id: searchParams.projectId, teamId: auth.teamId }, select: { id: true } }))?.id;
  const platform = searchParams.platform || '';
  const q = searchParams.q?.trim() || '';

  const where = {
    project: { teamId: auth.teamId },
    ...(projectId ? { projectId } : {}),
    ...(platform ? { platform } : {}),
    ...(q ? { OR: [{ name: { contains: q } }, { baseUrl: { contains: q } }, { packageName: { contains: q } }] } : {}),
  };

  const [rows, total, projects] = await Promise.all([
    prisma.application.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      skip,
      take,
      include: {
        project: { select: { id: true, name: true, key: true } },
        _count: { select: { testCases: true, tasks: true } },
      },
    }),
    prisma.application.count({ where }),
    prisma.project.findMany({ where: { teamId: auth.teamId }, select: { id: true, name: true, key: true }, orderBy: { createdAt: 'asc' } }),
  ]);

  const apps: AppListItem[] = rows.map((app) => {
    const config = parseConfig(app.configJson);
    return {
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
      project: app.project,
      counts: app._count,
      updatedAt: app.updatedAt.toISOString(),
    };
  });

  return (
    <div>
      <AppsView
        initialApps={apps}
        projects={projects}
        filters={{ projectId: projectId || '', platform, q }}
        canWrite={hasPermission(auth.role, 'asset.write')}
      />
      <div className="mt-4">
        <Pagination
          page={page}
          pageSize={pageSize}
          total={total}
          basePath="/apps"
          searchParams={{ projectId: projectId || undefined, platform: platform || undefined, q: q || undefined }}
        />
      </div>
    </div>
  );
}
