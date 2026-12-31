'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { AppWindow, Pencil, Plus, Search, Sparkles, Trash2 } from 'lucide-react';
import { apiSend, errorMessage } from '@/lib/client';
import { PLATFORMS, PLATFORM_LABELS } from '@/lib/constants';
import { formatRelative } from '@/lib/format';
import { AppFormDialog, type AppFormInitial, type AppFormProject } from './app-form-dialog';
import { PlatformBadge, SimulatedBadge } from './status-badge';
import { Button } from '@/components/ui/button';
import { Input, Label, Select } from '@/components/ui/input';
import { EmptyState } from '@/components/ui/states';

export interface AppListItem {
  id: string;
  projectId: string;
  name: string;
  platform: string;
  baseUrl: string | null;
  packageUrl: string | null;
  packageName: string | null;
  packageSize: number | null;
  repository: string | null;
  requirementText: string | null;
  allowLocal: boolean;
  openapi: { title?: string; version?: string; operationCount?: number } | null;
  project: { id: string; name: string; key: string };
  counts: { testCases: number; tasks: number };
  updatedAt: string;
}

export function AppsView({
  initialApps,
  projects,
  filters,
  canWrite,
}: {
  initialApps: AppListItem[];
  projects: AppFormProject[];
  filters: { projectId: string; platform: string; q: string };
  canWrite: boolean;
}) {
  const router = useRouter();
  const [apps, setApps] = useState(initialApps);
  const [editing, setEditing] = useState<AppFormInitial | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [projectId, setProjectId] = useState(filters.projectId);
  const [platform, setPlatform] = useState(filters.platform);
  const [keyword, setKeyword] = useState(filters.q);
  const [loadProjectId, setLoadProjectId] = useState(filters.projectId || projects[0]?.id || '');

  useEffect(() => {
    setApps(initialApps);
  }, [initialApps]);

  useEffect(() => {
    setProjectId(filters.projectId);
    setPlatform(filters.platform);
    setKeyword(filters.q);
    setLoadProjectId(filters.projectId || projects[0]?.id || '');
  }, [filters, projects]);

  function applyFilters(next?: Partial<{ projectId: string; platform: string; q: string }>) {
    const values = { projectId, platform, q: keyword, ...next };
    const params = new URLSearchParams();
    if (values.projectId) params.set('projectId', values.projectId);
    if (values.platform) params.set('platform', values.platform);
    if (values.q.trim()) params.set('q', values.q.trim());
    const query = params.toString();
    router.push(query ? `/apps?${query}` : '/apps');
  }

  function openCreate() {
    setEditing(null);
    setDialogOpen(true);
  }

  function openEdit(app: AppListItem) {
    setEditing({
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
      allowLocal: app.allowLocal,
      openapi: app.openapi,
    });
    setDialogOpen(true);
  }

  async function onDelete(app: AppListItem) {
    if (!window.confirm(`确认删除应用「${app.name}」？其关联用例的所属应用将被置空，历史任务与结果保留但不再关联此应用。`)) return;
    setBusyId(app.id);
    try {
      await apiSend(`/api/apps/${app.id}`, 'DELETE');
      setApps((list) => list.filter((item) => item.id !== app.id));
      toast.success('应用已删除');
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error, '删除应用失败'));
    } finally {
      setBusyId(null);
    }
  }

  async function onLoadExamples() {
    if (!loadProjectId) {
      toast.error('请先选择目标项目');
      return;
    }
    const project = projects.find((item) => item.id === loadProjectId);
    if (!window.confirm(`向项目「${project?.name || ''}」载入内置示例（5 个平台应用 + 示例用例）？`)) return;
    setBusyId('examples');
    try {
      const result = await apiSend<{ apps: number; cases: number }>('/api/apps/examples', 'POST', { projectId: loadProjectId });
      toast.success(`已载入 ${result.apps} 个示例应用与 ${result.cases} 条用例`);
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error, '载入示例失败'));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-semibold leading-tight tracking-[-0.01em] text-ink">应用管理</h1>
          <p className="mt-1 text-[13px] text-muted">
            统一管理 Web、APP、小程序、快应用与 API 测试资产。Web / API 支持真实执行检查，其余平台为明确标注的模拟适配器。
          </p>
        </div>
        {canWrite ? (
          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label="示例载入目标项目"
              value={loadProjectId}
              onChange={(event) => setLoadProjectId(event.target.value)}
              className="w-auto min-w-[150px]"
            >
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  载入示例到：{project.name}
                </option>
              ))}
            </Select>
            <Button variant="ai" size="sm" onClick={onLoadExamples} disabled={busyId === 'examples'}>
              <Sparkles /> {busyId === 'examples' ? '载入中…' : '一键载入示例'}
            </Button>
            <Button size="sm" onClick={openCreate}>
              <Plus /> 新建应用
            </Button>
          </div>
        ) : null}
      </div>

      <form
        className="console-card grid gap-3 p-3.5 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_180px_180px_auto]"
        onSubmit={(event) => {
          event.preventDefault();
          applyFilters();
        }}
      >
        <div>
          <Label htmlFor="apps-filter-q">搜索</Label>
          <Input
            id="apps-filter-q"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder="应用名称 / URL / 包名"
          />
        </div>
        <div>
          <Label htmlFor="apps-filter-project">项目</Label>
          <Select
            id="apps-filter-project"
            value={projectId}
            onChange={(event) => {
              setProjectId(event.target.value);
              applyFilters({ projectId: event.target.value });
            }}
          >
            <option value="">全部项目</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="apps-filter-platform">平台</Label>
          <Select
            id="apps-filter-platform"
            value={platform}
            onChange={(event) => {
              setPlatform(event.target.value);
              applyFilters({ platform: event.target.value });
            }}
          >
            <option value="">全部平台</option>
            {PLATFORMS.map((item) => (
              <option key={item} value={item}>
                {PLATFORM_LABELS[item]}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex items-end">
          <Button type="submit" variant="secondary" size="md" className="w-full lg:w-auto">
            <Search /> 筛选
          </Button>
        </div>
      </form>

      <section className="console-card overflow-hidden">
        {apps.length === 0 ? (
          <EmptyState
            className="border-0"
            icon={<AppWindow className="h-5 w-5" />}
            title="没有匹配的应用"
            description={canWrite ? '调整筛选条件，或点击「新建应用」添加 Web、APP、小程序、快应用、API 资产，也可以一键载入内置示例。' : '调整筛选条件；当前角色为只读成员，无法创建或修改应用。'}
            actionLabel={canWrite && !filters.projectId && !filters.platform && !filters.q ? '新建应用' : undefined}
            onAction={canWrite ? openCreate : undefined}
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>应用</th>
                  <th>平台</th>
                  <th>所属项目</th>
                  <th>目标 / 包信息</th>
                  <th>执行能力</th>
                  <th>用例 / 任务</th>
                  <th>更新时间</th>
                  <th className="text-right">操作</th>
                </tr>
              </thead>
              <tbody>
                {apps.map((app) => {
                  const real = app.platform === 'WEB' || app.platform === 'API';
                  return (
                    <tr key={app.id}>
                      <td>
                        <Link href={`/apps/${app.id}`} className="font-medium text-ink hover:text-blue-200">
                          {app.name}
                        </Link>
                        {app.openapi?.operationCount ? (
                          <div className="mt-0.5 text-[11.5px] text-violet-300">已解析 OpenAPI · {app.openapi.operationCount} 个操作</div>
                        ) : null}
                      </td>
                      <td>
                        <PlatformBadge platform={app.platform} />
                      </td>
                      <td className="text-[12.5px] text-muted">{app.project.name}</td>
                      <td>
                        <div className="max-w-[260px] truncate font-mono text-[12px] text-slate-300">{app.baseUrl || app.packageUrl || '—'}</div>
                        {app.packageName ? (
                          <div className="max-w-[260px] truncate text-[11.5px] text-muted">
                            {app.packageName}
                            {app.packageSize ? ` · ${(app.packageSize / 1024 / 1024).toFixed(1)} MB` : ''}
                          </div>
                        ) : null}
                      </td>
                      <td>
                        <SimulatedBadge simulated={!real} />
                      </td>
                      <td className="tabular">
                        {app.counts.testCases} / {app.counts.tasks}
                      </td>
                      <td className="whitespace-nowrap text-[12px] text-muted">{formatRelative(app.updatedAt)}</td>
                      <td>
                        <div className="flex items-center justify-end gap-1">
                          <Button variant="secondary" size="sm" asChild>
                            <Link href={`/tasks/new?projectId=${app.projectId}&applicationId=${app.id}`}>发起测试</Link>
                          </Button>
                          {canWrite ? (
                            <>
                              <Button variant="ghost" size="icon-sm" aria-label={`编辑应用 ${app.name}`} onClick={() => openEdit(app)}>
                                <Pencil />
                              </Button>
                              <Button variant="ghost" size="icon-sm" aria-label={`删除应用 ${app.name}`} onClick={() => onDelete(app)} disabled={busyId === app.id}>
                                <Trash2 />
                              </Button>
                            </>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <AppFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        projects={projects}
        initialProjectId={filters.projectId || projects[0]?.id}
        editing={editing}
        onSaved={() => router.refresh()}
      />
    </div>
  );
}
