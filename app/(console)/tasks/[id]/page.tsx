import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db/prisma';
import { requirePageAuth } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/rbac';
import { getTaskDetailForTeam } from '@/lib/task-detail';
import { Breadcrumbs, PageHeader } from '@/components/domain/page-header';
import { TaskDetailView } from '@/components/domain/task-detail-view';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const auth = await requirePageAuth();
  const task = await prisma.testTask.findFirst({
    where: { id: params.id, project: { teamId: auth.teamId } },
    select: { project: { select: { name: true } } },
  });
  return { title: task ? `任务详情｜${task.project.name}` : '任务详情' };
}

export default async function TaskDetailPage({ params }: { params: { id: string } }) {
  const auth = await requirePageAuth();
  const detail = await getTaskDetailForTeam(params.id, auth.teamId);
  if (!detail) notFound();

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
  const canWrite = hasPermission(auth.role, 'task.write');

  return (
    <div className="space-y-4">
      <PageHeader
        title="任务执行中心"
        description="实时查看任务进度、分步骤日志与五类测试结果；失败结果可一键提交缺陷。"
        meta={
          <Breadcrumbs
            items={[
              { label: '测试任务', href: '/tasks' },
              { label: detail.name },
            ]}
          />
        }
      />
      {canWrite ? null : (
        <div className="rounded-control border border-amber-500/30 bg-amber-500/[0.08] px-3 py-2 text-[12.5px] text-amber-200">
          当前角色为只读成员，可查看任务进度与结果，但不能启动、取消任务或提交缺陷。
        </div>
      )}
      <TaskDetailView initialTask={detail} members={members} canWrite={canWrite} />
    </div>
  );
}
