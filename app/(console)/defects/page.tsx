import type { Metadata } from 'next';
import { prisma } from '@/lib/db/prisma';
import { requirePageAuth } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/rbac';
import { getPagination } from '@/lib/api/http';
import { CLOSED_DEFECT_STATUSES } from '@/lib/constants';
import { PageHeader } from '@/components/domain/page-header';
import { DefectsView, type DefectListItem } from '@/components/domain/defects-view';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: '缺陷管理' };

export default async function DefectsPage({
  searchParams,
}: {
  searchParams: {
    projectId?: string;
    status?: string;
    severity?: string;
    assigneeId?: string;
    open?: string;
    q?: string;
    page?: string;
  };
}) {
  const auth = await requirePageAuth();
  const { page, pageSize, skip, take } = getPagination(
    new Request(`http://local/defects?page=${searchParams.page || 1}&pageSize=20`),
    { page: 1, pageSize: 20 },
  );

  const projectId =
    searchParams.projectId &&
    (await prisma.project.findFirst({ where: { id: searchParams.projectId, teamId: auth.teamId }, select: { id: true } }))?.id;
  const status = searchParams.status || '';
  const severity = searchParams.severity || '';
  const assigneeId = searchParams.assigneeId || '';
  const open = searchParams.open === 'true';
  const q = searchParams.q?.trim() || '';

  const where = {
    project: { teamId: auth.teamId },
    ...(projectId ? { projectId } : {}),
    ...(status ? { status } : {}),
    ...(open ? { status: { notIn: [...CLOSED_DEFECT_STATUSES] } } : {}),
    ...(severity ? { severity } : {}),
    ...(assigneeId ? { assigneeId } : {}),
    ...(q ? { OR: [{ title: { contains: q } }, { description: { contains: q } }, { externalKey: { contains: q } }] } : {}),
  };

  const [rows, total, projects, memberships, openCount, criticalCount] = await Promise.all([
    prisma.defect.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take,
      include: {
        project: { select: { id: true, name: true, key: true } },
        assignee: { select: { id: true, name: true, email: true } },
        creator: { select: { id: true, name: true } },
        result: {
          select: {
            id: true,
            status: true,
            category: true,
            taskId: true,
            task: { select: { id: true, name: true } },
            testCase: { select: { id: true, title: true } },
          },
        },
        _count: { select: { comments: true } },
      },
    }),
    prisma.defect.count({ where }),
    prisma.project.findMany({ where: { teamId: auth.teamId }, select: { id: true, name: true, key: true }, orderBy: { createdAt: 'asc' } }),
    prisma.membership.findMany({
      where: { teamId: auth.teamId },
      include: { user: { select: { id: true, name: true, email: true } } },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.defect.count({ where: { project: { teamId: auth.teamId }, status: { notIn: [...CLOSED_DEFECT_STATUSES] } } }),
    prisma.defect.count({
      where: { project: { teamId: auth.teamId }, severity: { in: ['CRITICAL', 'HIGH'] }, status: { notIn: [...CLOSED_DEFECT_STATUSES] } },
    }),
  ]);

  const defects: DefectListItem[] = rows.map((defect) => ({
    id: defect.id,
    title: defect.title,
    severity: defect.severity,
    status: defect.status,
    externalKey: defect.externalKey,
    externalUrl: defect.externalUrl,
    externalSystem: defect.externalSystem,
    syncError: defect.syncError,
    project: defect.project,
    assignee: defect.assignee,
    creator: defect.creator,
    result: defect.result,
    commentCount: defect._count.comments,
    createdAt: defect.createdAt.toISOString(),
    updatedAt: defect.updatedAt.toISOString(),
  }));
  const members = memberships.map((item) => ({
    id: item.user.id,
    name: item.user.name,
    email: item.user.email,
    role: item.role,
  }));
  const canWrite = hasPermission(auth.role, 'defect.write');

  return (
    <div>
      <PageHeader
        title="缺陷管理"
        description="集中跟踪失败结果转化的缺陷：状态流转、指派、评论、附件与 Jira / Linear / Webhook 外部同步。"
      />
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <div className="console-card p-4">
          <div className="text-[12.5px] text-muted">未关闭缺陷</div>
          <div className="mt-1.5 text-[26px] font-semibold leading-none tabular-nums text-amber-300">{openCount}</div>
        </div>
        <div className="console-card p-4">
          <div className="text-[12.5px] text-muted">高严重级别未关闭</div>
          <div className="mt-1.5 text-[26px] font-semibold leading-none tabular-nums text-red-300">{criticalCount}</div>
        </div>
        <div className="console-card p-4">
          <div className="text-[12.5px] text-muted">当前筛选结果</div>
          <div className="mt-1.5 text-[26px] font-semibold leading-none tabular-nums text-ink">{total}</div>
        </div>
      </div>
      <DefectsView
        initialDefects={defects}
        projects={projects}
        members={members}
        filters={{ projectId: searchParams.projectId, status, severity, assigneeId, open: searchParams.open, q }}
        page={page}
        pageSize={pageSize}
        total={total}
        canWrite={canWrite}
      />
    </div>
  );
}
