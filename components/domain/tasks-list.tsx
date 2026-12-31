'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ClipboardList, Copy, Plus, RotateCcw, Search, XCircle } from 'lucide-react';
import { apiSend, errorMessage } from '@/lib/client';
import { EXECUTION_MODE_LABELS, PLATFORM_SHORT, TASK_STATUSES, TASK_STATUS_LABELS } from '@/lib/constants';
import { formatDateTime } from '@/lib/format';
import { PlatformBadge, TaskStatusBadge, TestTypeBadge } from './status-badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input, Label, Select } from '@/components/ui/input';
import { EmptyState } from '@/components/ui/states';
import { cn } from '@/lib/utils';

export interface TaskListItem {
  id: string;
  name: string;
  status: string;
  progress: number;
  types: string[];
  executionMode: string;
  environment: string;
  browser: string;
  scheduledAt: string | null;
  createdAt: string;
  project: { id: string; name: string; key: string };
  application: { id: string; name: string; platform: string } | null;
  creator: { id: string; name: string };
  report: { id: string; score: number } | null;
  counts: { results: number };
  summary: { failed: number; total: number; gatePassed: boolean | null; realExecutions: number; simulatedExecutions: number; cancelled: boolean; error: string | null };
}

export interface TaskFilters {
  projectId: string;
  applicationId: string;
  status: string;
  q: string;
}

export function TasksList({
  initialTasks,
  projects,
  apps,
  filters,
  canWrite,
}: {
  initialTasks: TaskListItem[];
  projects: Array<{ id: string; name: string; key: string }>;
  apps: Array<{ id: string; name: string; projectId: string }>;
  filters: TaskFilters;
  canWrite: boolean;
}) {
  const router = useRouter();
  const [tasks, setTasks] = useState(initialTasks);
  const [state, setState] = useState(filters);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    setTasks(initialTasks);
  }, [initialTasks]);

  useEffect(() => {
    setState(filters);
  }, [filters]);

  const hasActive = tasks.some((task) => task.status === 'QUEUED' || task.status === 'RUNNING');
  useEffect(() => {
    if (!hasActive) return;
    const timer = window.setInterval(() => router.refresh(), 2000);
    return () => window.clearInterval(timer);
  }, [hasActive, router]);

  function apply(next?: Partial<TaskFilters>) {
    const values = { ...state, ...next };
    const params = new URLSearchParams();
    Object.entries(values).forEach(([key, value]) => {
      if (value) params.set(key, value);
    });
    const query = params.toString();
    router.push(query ? `/tasks?${query}` : '/tasks');
  }

  async function onAction(task: TaskListItem, action: 'cancel' | 'duplicate' | 'rerun') {
    if (action === 'cancel' && !window.confirm(`确认取消任务「${task.name}」？运行中的执行会被中止。`)) return;
    setBusyId(`${task.id}-${action}`);
    try {
      if (action === 'cancel') {
        await apiSend(`/api/tasks/${task.id}/cancel`, 'POST');
        setTasks((list) => list.map((item) => (item.id === task.id ? { ...item, status: 'CANCELLED' } : item)));
        toast.success('任务已取消');
      } else if (action === 'duplicate') {
        const copy = await apiSend<{ id: string }>(`/api/tasks/${task.id}/duplicate`, 'POST', { startNow: false });
        toast.success('已复制为草稿任务，可在详情中启动');
        router.push(`/tasks/${copy.id}`);
      } else {
        const rerun = await apiSend<{ id: string }>(`/api/tasks/${task.id}/rerun-failed`, 'POST');
        toast.success('已创建失败用例重跑任务');
        router.push(`/tasks/${rerun.id}`);
      }
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error, '操作失败，请稍后重试'));
    } finally {
      setBusyId(null);
    }
  }

  const visibleApps = apps.filter((app) => !state.projectId || app.projectId === state.projectId);
  const newHref = `/tasks/new${state.projectId ? `?projectId=${state.projectId}` : ''}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-semibold leading-tight tracking-[-0.01em] text-ink">测试任务</h1>
          <p className="mt-1 text-[13px] text-muted">查看排队、运行、完成与失败状态；支持取消、复制、失败用例重跑，以及随时查看每类结果与日志。</p>
        </div>
        {canWrite ? (
          <Link href={newHref} className={cn(buttonVariants({ size: 'sm' }))}>
            <Plus /> 新建测试任务
          </Link>
        ) : null}
      </div>

      <form
        className="console-card grid gap-3 p-3.5 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_180px_180px_160px_auto]"
        onSubmit={(event) => {
          event.preventDefault();
          apply();
        }}
      >
        <div>
          <Label htmlFor="tasks-filter-q">搜索任务名</Label>
          <Input id="tasks-filter-q" value={state.q} onChange={(event) => setState({ ...state, q: event.target.value })} placeholder="关键词" />
        </div>
        <div>
          <Label htmlFor="tasks-filter-project">项目</Label>
          <Select id="tasks-filter-project" value={state.projectId} onChange={(event) => apply({ projectId: event.target.value, applicationId: '' })}>
            <option value="">全部项目</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="tasks-filter-app">应用</Label>
          <Select id="tasks-filter-app" value={state.applicationId} onChange={(event) => apply({ applicationId: event.target.value })}>
            <option value="">全部应用</option>
            {visibleApps.map((app) => (
              <option key={app.id} value={app.id}>
                {app.name}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="tasks-filter-status">状态</Label>
          <Select id="tasks-filter-status" value={state.status} onChange={(event) => apply({ status: event.target.value })}>
            <option value="">全部状态</option>
            {TASK_STATUSES.map((status) => (
              <option key={status} value={status}>
                {TASK_STATUS_LABELS[status]}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex items-end">
          <Button type="submit" variant="secondary" size="md" className="w-full">
            <Search /> 筛选
          </Button>
        </div>
      </form>

      <section className="console-card overflow-hidden">
        {tasks.length === 0 ? (
          <EmptyState
            className="border-0"
            icon={<ClipboardList className="h-5 w-5" />}
            title="没有匹配的测试任务"
            description={canWrite ? '调整筛选条件，或新建一个测试任务：选择应用与用例、测试类型和执行策略后立即或定时执行。' : '调整筛选条件；当前角色为只读成员，无法创建任务。'}
            actionLabel={canWrite && !state.projectId && !state.status && !state.q ? '新建测试任务' : undefined}
            actionHref={canWrite ? newHref : undefined}
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>任务</th>
                  <th>应用 / 项目</th>
                  <th>测试类型</th>
                  <th>执行方式</th>
                  <th>状态与进度</th>
                  <th>报告</th>
                  <th>创建</th>
                  <th className="text-right">操作</th>
                </tr>
              </thead>
              <tbody>
                {tasks.map((task) => (
                  <tr key={task.id}>
                    <td>
                      <Link href={`/tasks/${task.id}`} className="block max-w-[280px] truncate font-medium text-ink hover:text-blue-200">
                        {task.name}
                      </Link>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-muted">
                        <span>{task.environment}</span>
                        {task.executionMode === 'AI_AUTONOMOUS' ? <span className="text-violet-300">· AI 自主</span> : null}
                      </div>
                    </td>
                    <td>
                      <div className="flex items-center gap-1.5 text-[12.5px] text-slate-300">
                        {task.application?.name ?? '—'}
                        {task.application ? <PlatformBadge platform={task.application.platform} /> : null}
                      </div>
                      <div className="text-[11.5px] text-muted">{task.project.key} · {PLATFORM_SHORT[task.application?.platform || ''] || ''}</div>
                    </td>
                    <td>
                      <div className="flex max-w-[210px] flex-wrap gap-1">
                        {task.types.map((type) => (
                          <TestTypeBadge key={type} type={type} />
                        ))}
                      </div>
                    </td>
                    <td className="text-[12px] text-slate-300">{EXECUTION_MODE_LABELS[task.executionMode] || task.executionMode}</td>
                    <td>
                      <TaskStatusBadge status={task.status} />
                      {task.status === 'RUNNING' || task.status === 'QUEUED' ? (
                        <div className="mt-1.5 flex items-center gap-2">
                          <div className="h-1.5 w-24 overflow-hidden rounded-full bg-hover" aria-hidden="true">
                            <div className="h-full rounded-full bg-gradient-to-r from-brand to-brand-cyan transition-[width] duration-200" style={{ width: `${Math.min(100, Math.max(0, task.progress))}%` }} />
                          </div>
                          <span className="text-[11px] text-muted tabular">{task.progress}%</span>
                        </div>
                      ) : null}
                      {task.status === 'DRAFT' && task.scheduledAt ? <div className="mt-1 text-[11px] text-muted">定时 {formatDateTime(task.scheduledAt)}</div> : null}
                      {task.status === 'CANCELLED' ? <div className="mt-1 text-[11px] text-muted">已手动取消</div> : null}
                    </td>
                    <td>
                      {task.report ? (
                        <Link href={`/reports/${task.report.id}`} className="text-[14px] font-semibold text-blue-200 tabular hover:text-cyan-200">
                          {task.report.score.toFixed(1)}
                        </Link>
                      ) : (
                        <span className="text-[12px] text-slate-500">—</span>
                      )}
                      {task.summary.total > 0 ? (
                        <div className="text-[11px] text-muted">
                          {task.summary.failed > 0 ? <span className="text-red-300">失败 {task.summary.failed}</span> : <span className="text-emerald-300">通过 {task.summary.total - task.summary.failed}</span>}
                          {task.summary.simulatedExecutions > 0 ? <span className="ml-1 text-amber-300/80">· 模拟 {task.summary.simulatedExecutions}</span> : null}
                        </div>
                      ) : null}
                    </td>
                    <td className="whitespace-nowrap text-[12px] text-muted">
                      {task.creator.name}
                      <div>{formatDateTime(task.createdAt)}</div>
                    </td>
                    <td>
                      <div className="flex items-center justify-end gap-1">
                        <Button variant="secondary" size="sm" asChild>
                          <Link href={`/tasks/${task.id}`}>详情</Link>
                        </Button>
                        {canWrite && ['QUEUED', 'RUNNING', 'DRAFT', 'FAILED'].includes(task.status) ? (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`取消任务 ${task.name}`}
                            title="取消任务"
                            onClick={() => onAction(task, 'cancel')}
                            disabled={busyId === `${task.id}-cancel`}
                          >
                            <XCircle />
                          </Button>
                        ) : null}
                        {canWrite && task.status === 'COMPLETED' && task.summary.failed > 0 ? (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`重跑失败用例 ${task.name}`}
                            title="失败用例重跑"
                            onClick={() => onAction(task, 'rerun')}
                            disabled={busyId === `${task.id}-rerun`}
                          >
                            <RotateCcw />
                          </Button>
                        ) : null}
                        {canWrite ? (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`复制任务 ${task.name}`}
                            title="复制任务"
                            onClick={() => onAction(task, 'duplicate')}
                            disabled={busyId === `${task.id}-duplicate`}
                          >
                            <Copy />
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
