import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db/prisma';
import { requirePageAuth } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/rbac';
import { parseJson } from '@/lib/api/http';
import type { CaseStep } from '@/lib/ai/types';
import { Breadcrumbs } from '@/components/domain/page-header';
import { CaseEditor } from '@/components/domain/case-editor';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const auth = await requirePageAuth();
  const item = await prisma.testCase.findFirst({
    where: { id: params.id, project: { teamId: auth.teamId } },
    select: { title: true, project: { select: { name: true } } },
  });
  return { title: item ? `${item.title}｜${item.project.name}` : '用例详情' };
}

export default async function CaseDetailPage({ params }: { params: { id: string } }) {
  const auth = await requirePageAuth();
  const item = await prisma.testCase.findFirst({
    where: { id: params.id, project: { teamId: auth.teamId } },
    include: { project: { select: { id: true, name: true, key: true } } },
  });
  if (!item) notFound();

  const [projects, apps, results] = await Promise.all([
    prisma.project.findMany({ where: { teamId: auth.teamId }, select: { id: true, name: true, key: true }, orderBy: { createdAt: 'asc' } }),
    prisma.application.findMany({
      where: { projectId: item.projectId },
      select: { id: true, name: true, projectId: true },
      orderBy: { name: 'asc' },
    }),
    prisma.testResult.findMany({
      where: { caseId: item.id },
      orderBy: { createdAt: 'desc' },
      take: 8,
      include: { task: { select: { id: true, name: true } } },
    }),
  ]);

  return (
    <div className="space-y-4">
      <Breadcrumbs items={[{ label: '测试用例', href: '/cases' }, { label: item.title }]} />
      <div>
        <h1 className="text-[24px] font-semibold leading-tight tracking-[-0.01em] text-ink">{item.title}</h1>
        <p className="mt-1 text-[13px] text-muted">编辑步骤与预期结果，或查看该用例的历史执行表现。</p>
      </div>
      <CaseEditor
        initialCase={{
          id: item.id,
          title: item.title,
          module: item.module,
          priority: item.priority,
          type: item.type,
          status: item.status,
          source: item.source,
          version: item.version,
          steps: parseJson<CaseStep[]>(item.stepsJson, []),
          expectedResult: item.expectedResult,
          tags: parseJson<string[]>(item.tagsJson, []),
          projectId: item.projectId,
          projectName: item.project.name,
          applicationId: item.applicationId,
          createdAt: item.createdAt.toISOString(),
          updatedAt: item.updatedAt.toISOString(),
        }}
        projects={projects}
        apps={apps}
        canWrite={hasPermission(auth.role, 'asset.write')}
        recentResults={results.map((result) => ({
          id: result.id,
          taskId: result.task.id,
          taskName: result.task.name,
          category: result.category,
          status: result.status,
          durationMs: result.durationMs,
          score: result.score,
          createdAt: result.createdAt.toISOString(),
        }))}
      />
    </div>
  );
}
