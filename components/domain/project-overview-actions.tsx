'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Pencil, Sparkles, Trash2 } from 'lucide-react';
import { apiSend, errorMessage } from '@/lib/client';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input, Label, Textarea } from '@/components/ui/input';

export function ProjectOverviewActions({
  project,
  canEdit,
  canDelete,
}: {
  project: { id: string; name: string; description: string; qualityThreshold: number };
  canEdit: boolean;
  canDelete: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    name: project.name,
    description: project.description,
    qualityThreshold: project.qualityThreshold,
  });
  const [error, setError] = useState<string | null>(null);

  async function onSave(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiSend(`/api/projects/${project.id}`, 'PATCH', {
        name: form.name,
        description: form.description,
        qualityThreshold: Number(form.qualityThreshold),
      });
      toast.success('项目信息已更新');
      setOpen(false);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function onLoadExample() {
    if (!window.confirm('载入示例资产会向当前项目追加 5 个平台应用与示例用例（不影响已有数据），继续？')) return;
    setBusy(true);
    try {
      const result = await apiSend<{ apps: number; cases: number }>('/api/apps/examples', 'POST', { projectId: project.id });
      toast.success(`已载入 ${result.apps} 个示例应用与 ${result.cases} 条示例用例`);
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err, '载入示例失败'));
    } finally {
      setBusy(false);
    }
  }

  async function onDelete() {
    if (!window.confirm(`确认删除项目「${project.name}」？其下所有应用、用例、任务、报告与缺陷会被级联删除，无法恢复。`)) return;
    setBusy(true);
    try {
      await apiSend(`/api/projects/${project.id}`, 'DELETE');
      toast.success('项目已删除');
      router.push('/projects');
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err, '删除失败'));
      setBusy(false);
    }
  }

  return (
    <>
      {canEdit ? (
        <>
          <Button variant="secondary" size="sm" onClick={onLoadExample} disabled={busy}>
            <Sparkles /> 载入示例资产
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setOpen(true)} disabled={busy}>
            <Pencil /> 编辑项目
          </Button>
        </>
      ) : null}
      {canDelete ? (
        <Button variant="danger-outline" size="sm" onClick={onDelete} disabled={busy} aria-label="删除项目">
          <Trash2 /> 删除
        </Button>
      ) : null}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>编辑项目</DialogTitle>
            <DialogDescription>修改项目名称、说明与质量门禁阈值。项目标识 Key 创建后不可修改。</DialogDescription>
          </DialogHeader>
          <form onSubmit={onSave} className="space-y-3.5">
            <div>
              <Label htmlFor="edit-project-name">项目名称</Label>
              <Input id="edit-project-name" required minLength={2} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div>
              <Label htmlFor="edit-project-desc">项目说明</Label>
              <Textarea id="edit-project-desc" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            <div>
              <Label htmlFor="edit-project-threshold">质量门禁阈值</Label>
              <Input
                id="edit-project-threshold"
                type="number"
                min={0}
                max={100}
                value={form.qualityThreshold}
                onChange={(e) => setForm({ ...form, qualityThreshold: Number(e.target.value) })}
              />
            </div>
            {error ? (
              <p role="alert" className="rounded-control border border-danger/40 bg-danger/10 px-3 py-2 text-[12.5px] text-red-200">
                {error}
              </p>
            ) : null}
            <DialogFooter>
              <Button variant="ghost" onClick={() => setOpen(false)}>
                取消
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? '保存中…' : '保存修改'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
