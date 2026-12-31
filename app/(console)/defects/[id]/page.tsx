import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db/prisma';
import { requirePageAuth } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/rbac';
import { parseJson } from '@/lib/api/http';
import { Breadcrumbs } from '@/components/domain/page-header';
import { DefectDetailView, type DefectDetail } from '@/components/domain/defect-detail-view';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const auth = await requirePageAuth();
  const defect = await prisma.defect.findFirst({
    where: { id: params.id, project: { teamId: auth.teamId } },
    select: { title: true, project: { select: { name: true } } },
  });
  return { title: defect ? `缺陷详情｜${defect.project.name}` : '缺陷详情' };
}

export default async function DefectDetailPage({ params }: { params: { id: string } }) {
  const auth = await requirePageAuth();
  const defect = await prisma.defect.findFirst({
    where: { id: params.id, project: { teamId: auth.teamId } },
    include: {
      project: { select: { id: true, name: true, key: true } },
      assignee: { select: { id: true, name: true, email: true } },
      creator: { select: { id: true, name: true, email: true } },
      result: {
        select: {
          id: true,
          status: true,
          category: true,
          errorMessage: true,
          taskId: true,
          task: { select: { id: true, name: true } },
          testCase: { select: { id: true, title: true, priority: true } },
        },
      },
      comments: {
        orderBy: { createdAt: 'asc' },
        include: { author: { select: { id: true, name: true, email: true } } },
      },
    },
  });
  if (!defect) notFound();

  const memberships = await prisma.membership.findMany({
    where: { teamId: auth.teamId },
    include: { user: { select: { id: true, name: true, email: true } } },
    orderBy: { createdAt: 'asc' },
  });
  const members = memberships.map((item) => ({
    id: item.user.id,
    name: item.user.name,
    email: item.user.email,
    role: item.role,
  }));

  const detail: DefectDetail = {
    id: defect.id,
    projectId: defect.projectId,
    resultId: defect.resultId,
    title: defect.title,
    description: defect.description,
    reproSteps: defect.reproSteps,
    expectedResult: defect.expectedResult,
    actualResult: defect.actualResult,
    environment: defect.environment,
    severity: defect.severity,
    status: defect.status,
    assigneeId: defect.assigneeId,
    externalKey: defect.externalKey,
    externalUrl: defect.externalUrl,
    externalSystem: defect.externalSystem,
    syncError: defect.syncError,
    attachments: parseJson<Array<Record<string, unknown>>>(defect.attachmentsJson, []),
    project: defect.project,
    assignee: defect.assignee,
    creator: defect.creator,
    result: defect.result,
    comments: defect.comments.map((comment) => ({
      id: comment.id,
      body: comment.body,
      author: comment.author,
      createdAt: comment.createdAt.toISOString(),
    })),
    createdAt: defect.createdAt.toISOString(),
    updatedAt: defect.updatedAt.toISOString(),
  };

  return (
    <div className="space-y-3">
      <Breadcrumbs
        items={[
          { label: '缺陷管理', href: '/defects' },
          { label: defect.title },
        ]}
      />
      <DefectDetailView initialDefect={detail} members={members} canWrite={hasPermission(auth.role, 'defect.write')} />
    </div>
  );
}
