'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Copy, Save, Trash2 } from 'lucide-react';
import { apiSend, errorMessage } from '@/lib/client';
import { CASE_PRIORITIES, CASE_SOURCES, CASE_TYPES, RESULT_STATUS_LABELS } from '@/lib/constants';
import type { CaseStep } from '@/lib/ai/types';
import { formatDateTime } from '@/lib/format';
import { CaseStepsEditor } from './case-steps-editor';
import { ResultStatusBadge } from './status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Label, Select, Textarea } from '@/components/ui/input';

const TYPE_LABELS: Record<string, string> = {
  FUNCTIONAL: '功能',
  API: '接口',
  UI: 'UI 兼容',
  PERFORMANCE: '性能',
  SECURITY: '安全隐私',
  REGRESSION: '回归',
};

export interface CaseEditorData {
  id: string;
  title: string;
  module: string;
  priority: string;
  type: string;
  status: string;
  source: string;
  version: number;
  steps: CaseStep[];
  expectedResult: string;
  tags: string[];
  projectId: string;
  projectName: string;
  applicationId: string | null;
  createdAt: string;
  updatedAt: string;
}

export function CaseEditor({
  initialCase,
  projects,
  apps,
  canWrite,
  recentResults,
}: {
  initialCase: CaseEditorData;
  projects: Array<{ id: string; name: string; key: string }>;
  apps: Array<{ id: string; name: string; projectId: string }>;
  canWrite: boolean;
  recentResults: Array<{ id: string; taskId: string; taskName: string; category: string; status: string; durationMs: number; score: number; createdAt: string }>;
}) {
  const router = useRouter();
  const [form, setForm] = useState({
    title: initialCase.title,
    module: initialCase.module,
    priority: initialCase.priority,
    type: initialCase.type,
    status: initialCase.status,
    expectedResult: initialCase.expectedResult,
    tagsText: initialCase.tags.join(', '),
    steps: initialCase.steps,
    applicationId: initialCase.applicationId || '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  function patch(update: Partial<typeof form>) {
    setForm((prev) => ({ ...prev, ...update }));
    setDirty(true);
  }

  async function onSave(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await apiSend(`/api/cases/${initialCase.id}`, 'PATCH', {
        title: form.title,
        module: form.module,
        priority: form.priority,
        type: form.type,
        status: form.status,
        expectedResult: form.expectedResult,
        tags: form.tagsText.split(/[,，|]/).map((tag) => tag.trim()).filter(Boolean),
        steps: form.steps,
        applicationId: form.applicationId || null,
      });
      setDirty(false);
      toast.success('用例已保存，版本号已更新');
      router.refresh();
    } catch (err) {
      setError(errorMessage(err, '保存用例失败'));
    } finally {
      setSaving(false);
    }
  }

  async function onDuplicate() {
    try {
      const copy = await apiSend<{ id: string }>(`/api/cases/${initialCase.id}/duplicate`, 'POST');
      toast.success('已复制用例');
      router.push(`/cases/${copy.id}`);
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err, '复制用例失败'));
    }
  }

  async function onDelete() {
    if (!window.confirm(`确认删除用例「${initialCase.title}」？此操作不可恢复。`)) return;
    try {
      await apiSend(`/api/cases/${initialCase.id}`, 'DELETE');
      toast.success('用例已删除');
      router.push('/cases');
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err, '删除用例失败'));
    }
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
      <form onSubmit={onSave} className="console-card space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="section-title">用例内容</h2>
            <Badge variant="neutral">v{initialCase.version}</Badge>
            <Badge variant="blue">{CASE_SOURCES[initialCase.source] || initialCase.source}</Badge>
            {!canWrite ? <Badge variant="amber">只读</Badge> : null}
          </div>
          {canWrite ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={onDuplicate}>
                <Copy /> 复制
              </Button>
              <Button type="button" variant="danger-outline" size="sm" onClick={onDelete}>
                <Trash2 /> 删除
              </Button>
              <Button type="submit" size="sm" disabled={saving || !dirty}>
                <Save /> {saving ? '保存中…' : dirty ? '保存修改' : '已保存'}
              </Button>
            </div>
          ) : null}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label htmlFor="edit-case-title">用例标题</Label>
            <Input
              id="edit-case-title"
              required
              minLength={2}
              maxLength={120}
              value={form.title}
              onChange={(event) => patch({ title: event.target.value })}
              disabled={!canWrite}
            />
          </div>
          <div>
            <Label htmlFor="edit-case-module">模块</Label>
            <Input id="edit-case-module" required value={form.module} onChange={(event) => patch({ module: event.target.value })} disabled={!canWrite} />
          </div>
          <div>
            <Label htmlFor="edit-case-app">关联应用</Label>
            <Select id="edit-case-app" value={form.applicationId} onChange={(event) => patch({ applicationId: event.target.value })} disabled={!canWrite}>
              <option value="">不关联应用</option>
              {apps.map((app) => (
                <option key={app.id} value={app.id}>
                  {app.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-3 gap-3 sm:col-span-2">
            <div>
              <Label htmlFor="edit-case-priority">优先级</Label>
              <Select id="edit-case-priority" value={form.priority} onChange={(event) => patch({ priority: event.target.value })} disabled={!canWrite}>
                {CASE_PRIORITIES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="edit-case-type">类型</Label>
              <Select id="edit-case-type" value={form.type} onChange={(event) => patch({ type: event.target.value })} disabled={!canWrite}>
                {CASE_TYPES.map((item) => (
                  <option key={item} value={item}>
                    {TYPE_LABELS[item] || item}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="edit-case-status">状态</Label>
              <Select id="edit-case-status" value={form.status} onChange={(event) => patch({ status: event.target.value })} disabled={!canWrite}>
                <option value="ACTIVE">启用</option>
                <option value="DRAFT">草稿</option>
                <option value="ARCHIVED">归档</option>
              </Select>
            </div>
          </div>
          <div>
            <Label htmlFor="edit-case-tags">标签（逗号分隔）</Label>
            <Input id="edit-case-tags" value={form.tagsText} onChange={(event) => patch({ tagsText: event.target.value })} disabled={!canWrite} />
          </div>
          <div>
            <Label htmlFor="edit-case-expected">总体预期结果</Label>
            <Input
              id="edit-case-expected"
              value={form.expectedResult}
              onChange={(event) => patch({ expectedResult: event.target.value })}
              disabled={!canWrite}
            />
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[13px] font-medium text-ink">测试步骤</span>
            <span className="text-[11.5px] text-muted">动作 / 目标 / 输入 / 预期结果</span>
          </div>
          <CaseStepsEditor steps={form.steps} onChange={(steps) => patch({ steps })} disabled={!canWrite} />
        </div>

        {error ? (
          <p role="alert" className="rounded-control border border-danger/40 bg-danger/10 px-3 py-2 text-[12.5px] text-red-200">
            {error}
          </p>
        ) : null}
        <p className="text-[11.5px] text-slate-500">
          创建于 {formatDateTime(initialCase.createdAt)} · 最近更新 {formatDateTime(initialCase.updatedAt)}
        </p>
      </form>

      <aside className="space-y-4">
        <section className="console-card p-4">
          <h2 className="section-title">所属项目</h2>
          <p className="mt-1.5 text-[13px] text-ink">{initialCase.projectName}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {canWrite ? (
              <Button variant="ai" size="sm" asChild>
                <Link href={`/tasks/new?projectId=${initialCase.projectId}&caseIds=${initialCase.id}`}>用此用例创建任务</Link>
              </Button>
            ) : null}
            <Button variant="secondary" size="sm" asChild>
              <Link href={`/cases?projectId=${initialCase.projectId}`}>返回列表</Link>
            </Button>
          </div>
        </section>

        <section className="console-card">
          <div className="border-b border-line px-4 py-3">
            <h2 className="section-title">最近执行结果</h2>
          </div>
          {recentResults.length === 0 ? (
            <p className="p-4 text-[12.5px] leading-relaxed text-muted">该用例尚未被执行。创建测试任务并选择此用例后，结果会显示在这里。</p>
          ) : (
            <ul className="divide-y divide-line/70">
              {recentResults.map((item) => (
                <li key={item.id} className="px-4 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <Link href={`/tasks/${item.taskId}`} className="truncate text-[12.5px] font-medium text-ink hover:text-blue-200">
                      {item.taskName}
                    </Link>
                    <ResultStatusBadge status={item.status} />
                  </div>
                  <div className="mt-1 text-[11.5px] text-muted">
                    {item.category} · {item.durationMs} ms · {RESULT_STATUS_LABELS[item.status] || item.status} · {formatDateTime(item.createdAt)}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </aside>
    </div>
  );
}
