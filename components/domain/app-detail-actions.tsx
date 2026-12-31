'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Pencil, Trash2 } from 'lucide-react';
import { apiSend, errorMessage } from '@/lib/client';
import { AppFormDialog, type AppFormInitial, type AppFormProject } from './app-form-dialog';
import { Button } from '@/components/ui/button';

export function AppDetailActions({
  app,
  projects,
  canWrite,
}: {
  app: AppFormInitial & { id: string; name: string };
  projects: AppFormProject[];
  canWrite: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function onDelete() {
    if (!window.confirm(`确认删除应用「${app.name}」？关联用例的所属应用将被置空，历史任务与结果保留。`)) return;
    setBusy(true);
    try {
      await apiSend(`/api/apps/${app.id}`, 'DELETE');
      toast.success('应用已删除');
      router.push('/apps');
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error, '删除应用失败'));
      setBusy(false);
    }
  }

  if (!canWrite) return null;

  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        <Pencil /> 编辑应用
      </Button>
      <Button variant="danger-outline" size="sm" onClick={onDelete} disabled={busy}>
        <Trash2 /> 删除
      </Button>
      <AppFormDialog
        open={open}
        onOpenChange={setOpen}
        projects={projects}
        editing={app}
        onSaved={() => router.refresh()}
      />
    </>
  );
}
