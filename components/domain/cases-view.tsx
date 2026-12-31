'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Copy, ListChecks, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react';
import { apiSend, errorMessage } from '@/lib/client';
import { CASE_PRIORITIES, CASE_SOURCES, CASE_TYPES, PRIORITY_LABELS } from '@/lib/constants';
const CASE_TYPE_LABELS: Record<string, string> = {
  FUNCTIONAL: '功能',
  API: '接口',
  UI: 'UI',
  PERFORMANCE: '性能',
  SECURITY: '安全',
  REGRESSION: '回归',
};
import { formatRelative } from '@/lib/format';
import { PlatformBadge, PriorityBadge, SourceBadge } from './status-badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input, Label, Select } from '@/components/ui/input';
import { EmptyState } from '@/components/ui/states';
import { cn } from '@/lib/utils';

export interface CaseRow {
  id: string;
  title: string;
  module: string;
  priority: string;
  type: string;
  source: string;
  stepCount: number;
  tags: string[];
  status: string;
  version: number;
  project: { id: string; name: string; key: string };
  application: { id: string; name: string; platform: string } | null;
  resultCount: number;
  updatedAt: string;
}

export interface CaseFilters {
  projectId: string;
  applicationId: string;
  module: string;
  tag: string;
  priority: string;
  type: string;
  source: string;
  q: string;
}

export function CasesView({
  initialCases,
  projects,
  apps,
  modules,
  filters,
  canWrite,
}: {
  initialCases: CaseRow[];
  projects: Array<{ id: string; name: string; key: string }>;
  apps: Array<{ id: string; name: string; platform: string; projectId: string }>;
  modules: string[];
  filters: CaseFilters;
  canWrite: boolean;
}) {
  const router = useRouter();
  const [cases, setCases] = useState(initialCases);
  const [state, setState] = useState(filters);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    setCases(initialCases);
  }, [initialCases]);

  useEffect(() => {
    setState(filters);
  }, [filters]);

  function apply(next?: Partial<CaseFilters>) {
    const values = { ...state, ...next };
    const params = new URLSearchParams();
    Object.entries(values).forEach(([key, value]) => {
      if (value && (key !== 'projectId' || value)) params.set(key, value);
    });
    const query = params.toString();
    router.push(query ? `/cases?${query}` : '/cases');
  }

  const visibleApps = apps.filter((app) => !state.projectId || app.projectId === state.projectId);
  const newHref = `/cases/new${state.projectId ? `?projectId=${state.projectId}${state.applicationId ? `&applicationId=${state.applicationId}` : ''}` : ''}`;
  const importHref = `/cases/new?tab=import${state.projectId ? `&projectId=${state.projectId}` : ''}${state.applicationId ? `&applicationId=${state.applicationId}` : ''}`;

  async function onDuplicate(row: CaseRow) {
    setBusyId(row.id);
    try {
      const copy = await apiSend<{ id: string; title: string }>(`/api/cases/${row.id}/duplicate`, 'POST');
      toast.success(`已复制为「${copy.title}」`);
      router.push(`/cases/${copy.id}`);
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error, '复制用例失败'));
    } finally {
      setBusyId(null);
    }
  }

  async function onDelete(row: CaseRow) {
    if (!window.confirm(`确认删除用例「${row.title}」？其历史执行结果将解除关联，操作不可恢复。`)) return;
    setBusyId(row.id);
    try {
      await apiSend(`/api/cases/${row.id}`, 'DELETE');
      setCases((list) => list.filter((item) => item.id !== row.id));
      toast.success('用例已删除');
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error, '删除用例失败'));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-semibold leading-tight tracking-[-0.01em] text-ink">测试用例</h1>
          <p className="mt-1 text-[13px] text-muted">按模块、标签、优先级与来源管理用例；支持 AI 生成审核、手工步骤编排与 CSV/JSON 批量导入。</p>
        </div>
        {canWrite ? (
          <div className="flex flex-wrap items-center gap-2">
            <Link href={importHref} className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }))}>
              <Upload /> 批量导入
            </Link>
            <Link href={newHref} className={cn(buttonVariants({ size: 'sm' }))}>
              <Plus /> 新建用例
            </Link>
          </div>
        ) : null}
      </div>

      <form
        className="console-card grid gap-3 p-3.5 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6"
        onSubmit={(event) => {
          event.preventDefault();
          apply();
        }}
      >
        <div className="sm:col-span-2 lg:col-span-2 xl:col-span-1">
          <Label htmlFor="case-filter-q">搜索</Label>
          <Input id="case-filter-q" value={state.q} onChange={(e) => setState({ ...state, q: e.target.value })} placeholder="标题 / 模块关键词" />
        </div>
        <div>
          <Label htmlFor="case-filter-project">项目</Label>
          <Select
            id="case-filter-project"
            value={state.projectId}
            onChange={(e) => apply({ projectId: e.target.value, applicationId: '' })}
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
          <Label htmlFor="case-filter-app">应用</Label>
          <Select id="case-filter-app" value={state.applicationId} onChange={(e) => apply({ applicationId: e.target.value })}>
            <option value="">全部应用</option>
            {visibleApps.map((app) => (
              <option key={app.id} value={app.id}>
                {app.name}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="case-filter-module">模块</Label>
          <Select id="case-filter-module" value={state.module} onChange={(e) => apply({ module: e.target.value })}>
            <option value="">全部模块</option>
            {modules.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="case-filter-priority">优先级</Label>
          <Select id="case-filter-priority" value={state.priority} onChange={(e) => apply({ priority: e.target.value })}>
            <option value="">全部优先级</option>
            {CASE_PRIORITIES.map((item) => (
              <option key={item} value={item}>
                {PRIORITY_LABELS[item]}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="case-filter-type">类型</Label>
          <Select id="case-filter-type" value={state.type} onChange={(e) => apply({ type: e.target.value })}>
            <option value="">全部类型</option>
            {CASE_TYPES.map((item) => (
              <option key={item} value={item}>
                {CASE_TYPE_LABELS[item] || item}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="case-filter-source">来源</Label>
          <Select id="case-filter-source" value={state.source} onChange={(e) => apply({ source: e.target.value })}>
            <option value="">全部来源</option>
            {Object.entries(CASE_SOURCES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="case-filter-tag">标签</Label>
          <Input id="case-filter-tag" value={state.tag} onChange={(e) => setState({ ...state, tag: e.target.value })} placeholder="如 smoke" />
        </div>
        <div className="flex items-end gap-2">
          <Button type="submit" variant="secondary" size="md" className="flex-1">
            <Search /> 筛选
          </Button>
        </div>
      </form>

      <section className="console-card overflow-hidden">
        {cases.length === 0 ? (
          <EmptyState
            className="border-0"
            icon={<ListChecks className="h-5 w-5" />}
            title="没有匹配的测试用例"
            description={
              hasActiveFilters(filters)
                ? '当前筛选条件下没有用例，可清空筛选或使用 AI 生成新用例。'
                : canWrite
                  ? '还没有用例。可用 AI 根据需求或 OpenAPI 生成结构化草案，或手工编写第一条用例。'
                  : '当前角色为只读成员，无法创建或修改用例。'
            }
            actionLabel={canWrite ? 'AI 生成 / 新建用例' : undefined}
            actionHref={canWrite ? newHref : undefined}
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>用例标题</th>
                  <th>模块 / 类型</th>
                  <th>优先级</th>
                  <th>来源</th>
                  <th>步骤</th>
                  <th>标签</th>
                  <th>被测应用</th>
                  <th>更新</th>
                  <th className="text-right">操作</th>
                </tr>
              </thead>
              <tbody>
                {cases.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <Link href={`/cases/${row.id}`} className="line-clamp-2 max-w-[340px] font-medium text-ink hover:text-blue-200">
                        {row.title}
                      </Link>
                      <div className="mt-0.5 text-[11.5px] text-muted">
                        {row.project.key} · v{row.version} · 执行 {row.resultCount} 次
                      </div>
                    </td>
                    <td>
                      <div className="text-[12.5px] text-slate-300">{row.module}</div>
                      <div className="text-[11.5px] text-muted">{CASE_TYPE_LABELS[row.type] || row.type}</div>
                    </td>
                    <td>
                      <PriorityBadge priority={row.priority} />
                    </td>
                    <td>
                      <SourceBadge source={row.source} />
                    </td>
                    <td className="tabular text-[12.5px]">{row.stepCount} 步</td>
                    <td>
                      <div className="flex max-w-[160px] flex-wrap gap-1">
                        {row.tags.slice(0, 3).map((tag) => (
                          <span key={tag} className="rounded border border-line bg-canvas/60 px-1.5 py-0.5 text-[10.5px] text-slate-400">
                            #{tag}
                          </span>
                        ))}
                        {row.tags.length > 3 ? <span className="text-[10.5px] text-muted">+{row.tags.length - 3}</span> : null}
                        {row.tags.length === 0 ? <span className="text-[11.5px] text-slate-500">—</span> : null}
                      </div>
                    </td>
                    <td>
                      {row.application ? (
                        <span className="inline-flex items-center gap-1.5 text-[12.5px]">
                          {row.application.name}
                          <PlatformBadge platform={row.application.platform} />
                        </span>
                      ) : (
                        <span className="text-[11.5px] text-slate-500">未关联</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap text-[12px] text-muted">{formatRelative(row.updatedAt)}</td>
                    <td>
                      <div className="flex items-center justify-end gap-1">
                        <Button variant="ghost" size="icon-sm" aria-label={`编辑用例 ${row.title}`} asChild>
                          <Link href={`/cases/${row.id}`}>
                            <Pencil />
                          </Link>
                        </Button>
                        {canWrite ? (
                          <>
                            <Button variant="ghost" size="icon-sm" aria-label={`复制用例 ${row.title}`} onClick={() => onDuplicate(row)} disabled={busyId === row.id}>
                              <Copy />
                            </Button>
                            <Button variant="ghost" size="icon-sm" aria-label={`删除用例 ${row.title}`} onClick={() => onDelete(row)} disabled={busyId === row.id}>
                              <Trash2 />
                            </Button>
                          </>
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

export function hasActiveFilters(filters: CaseFilters): boolean {
  return Object.values(filters).some((value) => Boolean(value));
}
