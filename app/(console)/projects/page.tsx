import type { Metadata } from 'next';
import { prisma } from '@/lib/db/prisma';
import { requirePageAuth } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/rbac';
import { ProjectsView } from '@/components/domain/projects-view';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: '项目' };

export default async function ProjectsPage({ searchParams }: { searchParams: { create?: string } }) {
  const auth = await requirePageAuth();
  const projects = await prisma.project.findMany({
    where: { teamId: auth.teamId },
    orderBy: { updatedAt: 'desc' },
    include: {
      _count: { select: { applications: true, testCases: true, tasks: true, defects: true, reports: true } },
      reports: { orderBy: { createdAt: 'desc' }, take: 1, select: { id: true, score: true, createdAt: true } },
    },
  });

  return (
    <ProjectsView
      initialProjects={projects.map((project) => ({
        id: project.id,
        name: project.name,
        description: project.description,
        key: project.key,
        qualityThreshold: project.qualityThreshold,
        updatedAt: project.updatedAt.toISOString(),
        counts: project._count,
        latestReport: project.reports[0]
          ? {
              id: project.reports[0].id,
              score: project.reports[0].score,
              createdAt: project.reports[0].createdAt.toISOString(),
            }
          : null,
      }))}
      canCreate={hasPermission(auth.role, 'project.create')}
      canDelete={hasPermission(auth.role, 'project.delete')}
      initialCreateOpen={searchParams.create === '1'}
    />
  );
}
