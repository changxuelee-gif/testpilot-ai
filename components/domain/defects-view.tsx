'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bug, MessageSquare, Plus, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  DEFECT_SEVERITIES,
  DEFECT_STATUSES,
  DEFECT_STATUS_LABELS,
  SEVERITY_LABELS,
} from '@/lib/constants';
import { formatDateTime } from '@/lib/format';
import { buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/states';
import { DefectCreateDialog, type DefectMember } from '@/components/domain/defect-create-dialog';
import { DefectStatusBadge, SeverityBadge, TestTypeBadge } from '@/components/domain/status-badge';
import { Pagination } from '@/components/domain/page-header';

export interface DefectListItem {
  id: string;
  title: string;
  severity: string;
  status: string;
  externalKey: string | null;
  externalUrl: string | null;
  externalSystem: string | null;
  syncError: string | null;
  project: { id: string; name: string; key: string };
  assignee: { id: string; name: string; email: string } | null;
  creator: { id: string; name: string } | null;
  result: {
    id: string;
    status: string;
    category: string;
    taskId: string;
    task: { id: string; name: string };
    testCase: { id: string; title: string } | null;
  } | null;
  commentCount: number;
  createdAt: string;
  updatedAt: string;
}

export function DefectsView({
  initialDefects,
  projects,
  members,
  filters,
  page,
  pageSize,
  total,
  canWrite,
}: {
  initialDefects: DefectListItem[];
  projects: Array<{ id: string; name: string; key: string }>;
  members: DefectMember[];
  filters: {
    projectId?: string;
    status?: string;
    severity?: string;
    assigneeId?: string;
    open?: string;
    q?: string;
  };
  page: number;
  pageSize: number;
  total: number;
  canWrite: boolean;
}) {
  const router = useRouter();
  const [createOpen, setCreateOpen] = React.useState(false);
  const [targetProjectId, setTargetProjectId] = React.useState(filters.projectId || projects[0]?.id || '');
  const defects = initialDefects;
  const targetProject = projects.find((item) => item.id === targetProjectId) || projects[0] || null;

  React.useEffect(() => {
    setTargetProjectId(filters.projectId || projects[0]?.id || '');
  }, [filters.projectId, projects]);

  const hasFilters = Boolean(filters.projectId || filters.status || filters.severity || filters.assigneeId || filters.open || filters.q);

  return (
    <div>
      <form method="get" className="mb-3 flex flex-wrap items-end gap-2">
        <div className="min-w-[180px] flex-1">
          <label htmlFor="defect-q" className="mb-1 block text-[11.5px] text-muted">
            关键词
          </label>
          <input
            id="defect-q"
            name="q"
            defaultValue={filters.q || ''}
            placeholder="搜索标题 / 描述 / 外部单号"
            className="console-input h-9 text-[12.5px]"
          />
        </div>
        <div>
          <label htmlFor="defect-project" className="mb-1 block text-[11.5px] text-muted">
            项目
          </label>
          <select id="defect-project" name="projectId" defaultValue={filters.projectId || ''} className="console-input h-9 w-auto min-w-[150px] text-[12.5px]">
            <option value="">全部项目</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="defect-status" className="mb-1 block text-[11.5px] text-muted">
            状态
          </label>
          <select id="defect-status" name="status" defaultValue={filters.status || ''} className="console-input h-9 w-auto text-[12.5px]">
            <option value="">全部</option>
            {DEFECT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {DEFECT_STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="defect-severity" className="mb-1 block text-[11.5px] text-muted">
            严重级别
          </label>
          <select id="defect-severity" name="severity" defaultValue={filters.severity || ''} className="console-input h-9 w-auto text-[12.5px]">
            <option value="">全部</option>
            {DEFECT_SEVERITIES.map((severity) => (
              <option key={severity} value={severity}>
                {SEVERITY_LABELS[severity]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="defect-assignee" className="mb-1 block text-[11.5px] text-muted">
            指派
          </label>
          <select id="defect-assignee" name="assigneeId" defaultValue={filters.assigneeId || ''} className="console-input h-9 w-auto text-[12.5px]">
            <option value="">全部</option>
            {members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.name}
              </option>
            ))}
          </select>
        </div>
        <label className="flex h-9 cursor-pointer items-center gap-1.5 rounded-control border border-line bg-card px-2.5 text-[12.5px] text-muted">
          <input type="checkbox" name="open" value="true" defaultChecked={filters.open === 'true'} className="h-3.5 w-3.5 accent-brand" />
          仅未关闭
        </label>
        <button type="submit" className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'h-9')}>
          筛选
        </button>
        {hasFilters ? (
          <Link href="/defects" className="flex h-9 items-center gap-1 text-[12.5px] text-muted hover:text-ink">
            <RefreshCw className="h-3.5 w-3.5" /> 重置
          </Link>
        ) : null}
        {canWrite ? (
          <button type="button" onClick={() => setCreateOpen(true)} className={cn(buttonVariants({ size: 'sm' }), 'ml-auto h-9')}>
            <Plus className="h-3.5 w-3.5" /> 新建缺陷
          </button>
        ) : null}
      </form>

      {defects.length === 0 ? (
        <EmptyState
          icon={<Bug className="h-5 w-5" />}
          title={hasFilters ? '没有符合条件的缺陷' : '暂无缺陷'}
          description={
            hasFilters
              ? '尝试调整筛选条件或重置筛选。缺陷也会在测试任务 / 报告的失败结果中一键创建并自动关联。'
              : '在测试任务或报告中对失败结果提交缺陷，或点击“新建缺陷”手工登记，后续可指派、流转状态、评论并同步外部系统。'
          }
          actionLabel={canWrite && !hasFilters ? '新建缺陷' : undefined}
          onAction={canWrite && !hasFilters ? () => setCreateOpen(true) : undefined}
          actionHref={hasFilters ? '/defects' : undefined}
        />
      ) : (
        <div className="console-card overflow-hidden">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>缺陷</th>
                  <th>项目</th>
                  <th>严重级别</th>
                  <th>状态</th>
                  <th>指派</th>
                  <th>关联任务 / 结果</th>
                  <th>评论</th>
                  <th>更新时间</th>
                  <th className="text-right">操作</th>
                </tr>
              </thead>
              <tbody>
                {defects.map((defect) => (
                  <tr key={defect.id}>
                    <td className="max-w-[320px]">
                      <Link href={`/defects/${defect.id}`} className="block font-medium text-ink hover:text-brand-cyan">
                        <span className="line-clamp-2">{defect.title}</span>
                      </Link>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted">
                        {defect.externalKey ? (
                          <span className="rounded-control border border-brand/30 bg-brand/10 px-1.5 py-0.5 text-brand-cyan">
                            {defect.externalSystem || '外部'} · {defect.externalKey}
                          </span>
                        ) : null}
                        {defect.syncError ? <span className="text-amber-300">同步失败</span> : null}
                        <span>由 {defect.creator?.name || '系统 / 已删除用户'} 创建</span>
                      </div>
                    </td>
                    <td className="whitespace-nowrap text-muted">{defect.project.name}</td>
                    <td>
                      <SeverityBadge severity={defect.severity} />
                    </td>
                    <td>
                      <DefectStatusBadge status={defect.status} />
                    </td>
                    <td className="whitespace-nowrap text-[12.5px]">
                      {defect.assignee ? <span className="text-slate-200">{defect.assignee.name}</span> : <span className="text-muted">未指派</span>}
                    </td>
                    <td className="max-w-[220px]">
                      {defect.result ? (
                        <div>
                          <Link href={`/tasks/${defect.result.taskId}`} className="block truncate text-[12.5px] text-brand-cyan hover:text-blue-200">
                            {defect.result.task.name}
                          </Link>
                          <div className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-muted">
                            <TestTypeBadge type={defect.result.category} />
                            <span className="truncate">{defect.result.testCase?.title || '未关联用例'}</span>
                          </div>
                        </div>
                      ) : (
                        <span className="text-[12px] text-muted">手工登记</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap tabular-nums text-slate-200">
                      <span className="inline-flex items-center gap-1">
                        <MessageSquare className="h-3.5 w-3.5 text-muted" /> {defect.commentCount}
                      </span>
                    </td>
                    <td className="whitespace-nowrap text-[12.5px] text-muted">{formatDateTime(defect.updatedAt)}</td>
                    <td className="text-right">
                      <Link href={`/defects/${defect.id}`} className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }))}>
                        查看
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pageSize={pageSize} total={total} basePath="/defects" searchParams={{ ...filters, page: String(page) }} />
        </div>
      )}

      {canWrite && targetProject ? (
        <DefectCreateDialog
          open={createOpen}
          onOpenChange={setCreateOpen}
          projectId={targetProject.id}
          members={members}
          onCreated={() => {
            router.refresh();
          }}
        />
      ) : null}
      {createOpen && targetProject ? (
        <p className="mt-2 text-[11.5px] text-muted">新缺陷将创建到项目：{targetProject.name}（可在顶部项目筛选中切换）</p>
      ) : null}
    </div>
  );
}
