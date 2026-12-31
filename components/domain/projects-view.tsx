'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { FolderKanban, Plus, Sparkles, Trash2 } from 'lucide-react';
import { apiSend, errorMessage } from '@/lib/client';
import { formatDate, formatNumber } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input, Label, Textarea } from '@/components/ui/input';
import { EmptyState } from '@/components/ui/states';

export interface ProjectListItem {
  id: string;
  name: string;
  description: string;
  key: string;
  qualityThreshold: number;
  updatedAt: string;
  counts: { applications: number; testCases: number; tasks: number; defects: number; reports: number };
  latestReport: { id: string; score: number; createdAt: string } | null;
}

export function ProjectsView({
  initialProjects,
  canCreate,
  canDelete,
  initialCreateOpen,
}: {
  initialProjects: ProjectListItem[];
  canCreate: boolean;
  canDelete: boolean;
  initialCreateOpen?: boolean;
}) {
  const router = useRouter();
  const [projects, setProjects] = useState(initialProjects);
  const [open, setOpen] = useState(Boolean(initialCreateOpen && canCreate));
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ name: '', key: '', description: '', qualityThreshold: 80, loadExample: true });
  const [formError, setFormError] = useState<string | null>(null);

  async function onCreate(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    setBusy(true);
    try {
      const created = await apiSend<{ id: string; example?: { apps: number; cases: number } | null }>('/api/projects', 'POST', {
        name: form.name,
        key: form.key.toUpperCase(),
        description: form.description,
        qualityThreshold: Number(form.qualityThreshold),
        loadExample: form.loadExample,
      });
      toast.success(
        created.example
          ? `项目已创建，并载入 ${created.example.apps} 个示例应用与 ${created.example.cases} 条用例`
          : '项目已创建',
      );
      setOpen(false);
      router.push(`/projects/${created.id}`);
      router.refresh();
    } catch (error) {
      setFormError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function onDelete(project: ProjectListItem) {
    if (!window.confirm(`确认删除项目「${project.name}」？项目下的应用、用例、任务、报告与缺陷将一并删除，且无法恢复。`)) return;
    setBusy(true);
    try {
      await apiSend(`/api/projects/${project.id}`, 'DELETE');
      setProjects((list) => list.filter((item) => item.id !== project.id));
      toast.success('项目已删除');
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error, '删除项目失败'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-semibold leading-tight tracking-[-0.01em] text-ink">项目</h1>
          <p className="mt-1 text-[13px] text-muted">
            项目是应用、用例、任务、报告与缺陷的隔离边界；创建项目时可一键载入示例资产。
          </p>
        </div>
        {canCreate ? (
          <Button onClick={() => setOpen(true)} size="sm">
            <Plus /> 新建项目
          </Button>
        ) : null}
      </div>

      {projects.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="h-5 w-5" />}
          title="还没有项目"
          description={canCreate ? '创建第一个项目，勾选「载入内置示例」即可获得 5 个平台应用、测试用例与历史报告。' : '当前角色为只读成员，请联系团队管理员或所有者创建项目。'}
          actionLabel={canCreate ? '创建项目' : undefined}
          onAction={canCreate ? () => setOpen(true) : undefined}
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {projects.map((project) => (
            <Card key={project.id} className="flex flex-col">
              <CardHeader>
                <div className="min-w-0">
                  <div className="text-[11.5px] font-medium tracking-[0.04em] text-brand-cyan">{project.key}</div>
                  <CardTitle className="mt-0.5">
                    <Link href={`/projects/${project.id}`} className="hover:text-blue-200">
                      {project.name}
                    </Link>
                  </CardTitle>
                </div>
                {project.latestReport ? (
                  <div className="text-right">
                    <div className="text-[20px] font-semibold text-ink tabular">{formatNumber(project.latestReport.score)}</div>
                    <div className="text-[11px] text-muted">最新质量分</div>
                  </div>
                ) : null}
              </CardHeader>
              <CardContent className="flex flex-1 flex-col gap-3">
                <p className="line-clamp-2 min-h-[38px] text-[12.5px] leading-relaxed text-muted">
                  {project.description || '暂无项目说明'}
                </p>
                <div className="grid grid-cols-4 gap-2 rounded-control border border-line bg-canvas/60 p-2.5 text-center">
                  {[
                    { label: '应用', value: project.counts.applications },
                    { label: '用例', value: project.counts.testCases },
                    { label: '任务', value: project.counts.tasks },
                    { label: '缺陷', value: project.counts.defects },
                  ].map((item) => (
                    <div key={item.label}>
                      <div className="text-[16px] font-semibold text-ink tabular">{item.value}</div>
                      <div className="text-[11px] text-muted">{item.label}</div>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between gap-2 pt-1 text-[12px] text-muted">
                  <span>门槛 {project.qualityThreshold} · {formatDate(project.updatedAt)} 更新</span>
                  <div className="flex items-center gap-1">
                    {canDelete ? (
                      <Button variant="ghost" size="icon-sm" aria-label={`删除项目 ${project.name}`} onClick={() => onDelete(project)} disabled={busy}>
                        <Trash2 />
                      </Button>
                    ) : null}
                    <Button variant="secondary" size="sm" asChild>
                      <Link href={`/projects/${project.id}`}>进入项目</Link>
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>新建项目</DialogTitle>
            <DialogDescription>项目归属于当前团队。创建后可继续配置应用、用例与集成。</DialogDescription>
          </DialogHeader>
          <form onSubmit={onCreate} className="space-y-3.5">
            <div>
              <Label htmlFor="project-name">项目名称</Label>
              <Input
                id="project-name"
                required
                minLength={2}
                maxLength={60}
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                placeholder="例如：云享商城质量保障"
              />
            </div>
            <div>
              <Label htmlFor="project-key">项目标识（Key）</Label>
              <Input
                id="project-key"
                required
                value={form.key}
                onChange={(event) => setForm({ ...form, key: event.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '') })}
                placeholder="MALL_QA，2-12 位大写字母/数字/下划线"
                pattern="^[A-Z][A-Z0-9_]{1,11}$"
              />
            </div>
            <div>
              <Label htmlFor="project-desc">项目说明</Label>
              <Textarea
                id="project-desc"
                value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
                placeholder="描述被测业务范围、质量目标与协作约定"
              />
            </div>
            <div>
              <Label htmlFor="project-threshold">质量门禁阈值（0-100）</Label>
              <Input
                id="project-threshold"
                type="number"
                min={0}
                max={100}
                value={form.qualityThreshold}
                onChange={(event) => setForm({ ...form, qualityThreshold: Number(event.target.value) })}
              />
            </div>
            <label className="flex cursor-pointer items-start gap-2.5 rounded-control border border-line bg-canvas/60 p-3 text-[12.5px]">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 accent-blue-500"
                checked={form.loadExample}
                onChange={(event) => setForm({ ...form, loadExample: event.target.checked })}
              />
              <span>
                <span className="flex items-center gap-1.5 font-medium text-ink">
                  <Sparkles className="h-3.5 w-3.5 text-brand-violet" /> 载入内置示例资产
                </span>
                <span className="mt-0.5 block text-muted">包含 Web / APP / 小程序 / 快应用 / API 五个平台应用、12+ 条用例与 AI 示例需求。</span>
              </span>
            </label>
            {formError ? (
              <p role="alert" className="rounded-control border border-danger/40 bg-danger/10 px-3 py-2 text-[12.5px] text-red-200">
                {formError}
              </p>
            ) : null}
            <DialogFooter>
              <Button variant="ghost" onClick={() => setOpen(false)}>
                取消
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? '创建中…' : '创建项目'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
