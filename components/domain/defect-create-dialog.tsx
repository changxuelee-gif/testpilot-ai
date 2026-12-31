'use client';

import * as React from 'react';
import { toast } from 'sonner';
import { Bug, Loader2 } from 'lucide-react';
import { apiSend, errorMessage } from '@/lib/client';
import {
  DEFECT_SEVERITIES,
  SEVERITY_LABELS,
  TEST_TYPE_LABELS,
} from '@/lib/constants';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input, Label, Select, Textarea } from '@/components/ui/input';

export interface DefectMember {
  id: string;
  name: string;
  email?: string;
  role?: string;
}

export interface DefectSource {
  resultId: string;
  caseTitle?: string | null;
  category: string;
  errorMessage?: string | null;
  environment?: string;
  browser?: string;
  taskName?: string;
  logs?: Array<{ time: string; level: string; message: string }>;
  steps?: Array<{ action: string; target?: string; input?: string; expected?: string }>;
  artifacts?: Array<{ type: string; name: string; url?: string; description?: string }>;
}

interface DefectCreateResponse {
  id: string;
  title: string;
  severity: string;
  status: string;
  externalKey: string | null;
  externalUrl: string | null;
  externalSystem: string | null;
  syncError: string | null;
  sync: {
    attempted: boolean;
    success: boolean;
    system?: string;
    externalKey?: string;
    externalUrl?: string;
    error?: string;
  } | null;
}

function buildReproSteps(source: DefectSource): string {
  if (source.steps && source.steps.length > 0) {
    return source.steps
      .map((step, index) => `${index + 1}. ${step.action}${step.target ? ` ${step.target}` : ''}${step.input ? `（输入：${step.input}）` : ''}`)
      .join('\n');
  }
  if (source.logs && source.logs.length > 0) {
    return source.logs
      .filter((item) => item.level === 'error' || item.level === 'warn' || item.level === 'info')
      .slice(0, 8)
      .map((item, index) => `${index + 1}. [${item.level}] ${item.message}`)
      .join('\n');
  }
  return `1. 执行测试任务「${source.taskName || '未命名任务'}」\n2. 运行用例「${source.caseTitle || '未关联用例'}」\n3. 观察到执行失败`;
}

function buildAttachments(source: DefectSource) {
  const list = source.artifacts || [];
  return list
    .slice(0, 12)
    .map((item) => ({
      type: item.type || 'link',
      name: item.name || '执行产物',
      ...(item.url ? { url: item.url } : {}),
      ...(item.description ? { description: item.description } : {}),
    }));
}

export function DefectCreateDialog({
  open,
  onOpenChange,
  projectId,
  source,
  members = [],
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  source?: DefectSource | null;
  members?: DefectMember[];
  onCreated?: (defect: DefectCreateResponse) => void;
}) {
  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [reproSteps, setReproSteps] = React.useState('');
  const [expectedResult, setExpectedResult] = React.useState('');
  const [actualResult, setActualResult] = React.useState('');
  const [environment, setEnvironment] = React.useState('');
  const [severity, setSeverity] = React.useState('MEDIUM');
  const [assigneeId, setAssigneeId] = React.useState('');
  const [sync, setSync] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [localError, setLocalError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    if (source) {
      setTitle(`[${TEST_TYPE_LABELS[source.category] || source.category}] ${source.caseTitle || '测试结果'} 执行失败`);
      setDescription(source.errorMessage || `任务「${source.taskName || ''}」执行失败，请在复现步骤中查看日志与上下文。`);
      setReproSteps(buildReproSteps(source));
      setExpectedResult('用例全部步骤与断言通过，无错误日志');
      setActualResult(source.errorMessage || '实际结果与预期不符，详见执行日志');
      setEnvironment([source.environment, source.browser].filter(Boolean).join(' · '));
      setSeverity(source.category === 'SECURITY_PRIVACY' || source.category === 'FUNCTIONAL' ? 'HIGH' : 'MEDIUM');
      setSync(false);
    } else {
      setTitle('');
      setDescription('');
      setReproSteps('');
      setExpectedResult('');
      setActualResult('');
      setEnvironment('');
      setSeverity('MEDIUM');
      setSync(false);
    }
    setAssigneeId('');
    setLocalError(null);
  }, [open, source]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (title.trim().length < 4) {
      setLocalError('缺陷标题至少 4 个字符');
      return;
    }
    setSubmitting(true);
    setLocalError(null);
    try {
      const result = await apiSend<DefectCreateResponse>('/api/defects', 'POST', {
        projectId,
        ...(source ? { resultId: source.resultId } : {}),
        title: title.trim(),
        description: description.trim(),
        reproSteps: reproSteps.trim(),
        expectedResult: expectedResult.trim(),
        actualResult: actualResult.trim(),
        environment: environment.trim(),
        severity,
        assigneeId: assigneeId || null,
        attachments: source ? buildAttachments(source) : [],
        sync,
      });
      if (result.sync?.attempted && !result.sync.success) {
        toast.warning('缺陷已保存到平台，但外部同步失败', {
          description: result.sync.error || result.syncError || '请检查集成中心的缺陷工具配置后重试同步',
        });
      } else if (result.sync?.attempted && result.sync.success) {
        toast.success('缺陷已创建并同步到外部系统', {
          description: result.externalKey ? `外部单号：${result.externalKey}` : undefined,
        });
      } else {
        toast.success('缺陷已创建', { description: '可在缺陷列表中继续流转、指派和评论' });
      }
      onCreated?.(result);
      onOpenChange(false);
    } catch (error) {
      const message = errorMessage(error, '创建缺陷失败');
      setLocalError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (!submitting ? onOpenChange(next) : undefined)}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Bug className="h-4 w-4 text-red-300" /> 提交缺陷
          </DialogTitle>
          <DialogDescription>
            {source
              ? '缺陷会关联到当前失败结果。同步外部系统失败不会影响平台内缺陷保存。'
              : '填写缺陷信息并保存到所选项目。同步外部系统失败不会影响平台内缺陷保存。'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="space-y-1.5">
            <Label htmlFor="defect-title">标题</Label>
            <Input
              id="defect-title"
              value={title}
              maxLength={160}
              required
              onChange={(event) => setTitle(event.target.value)}
              placeholder="简要描述问题现象"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="defect-severity">严重级别</Label>
              <Select id="defect-severity" value={severity} onChange={(event) => setSeverity(event.target.value)}>
                {DEFECT_SEVERITIES.map((item) => (
                  <option key={item} value={item}>
                    {SEVERITY_LABELS[item]}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="defect-assignee">指派给</Label>
              <Select id="defect-assignee" value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)}>
                <option value="">暂不指派</option>
                {members.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name}（{member.email || member.role || '成员'}）
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="defect-description">描述</Label>
            <Textarea id="defect-description" value={description} onChange={(event) => setDescription(event.target.value)} rows={2} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="defect-repro">复现步骤</Label>
            <Textarea id="defect-repro" value={reproSteps} onChange={(event) => setReproSteps(event.target.value)} rows={4} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="defect-expected">期望结果</Label>
              <Textarea id="defect-expected" value={expectedResult} onChange={(event) => setExpectedResult(event.target.value)} rows={2} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="defect-actual">实际结果</Label>
              <Textarea id="defect-actual" value={actualResult} onChange={(event) => setActualResult(event.target.value)} rows={2} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="defect-environment">环境</Label>
            <Input id="defect-environment" value={environment} onChange={(event) => setEnvironment(event.target.value)} />
          </div>
          <label className="flex cursor-pointer items-start gap-2.5 rounded-control border border-line bg-sidebar/60 px-3 py-2.5 text-[12.5px] text-muted">
            <input
              type="checkbox"
              className="mt-0.5 h-3.5 w-3.5 accent-brand"
              checked={sync}
              onChange={(event) => setSync(event.target.checked)}
            />
            <span>
              创建后同步到已配置的外部缺陷系统（Jira / Linear / Webhook）。
              <span className="block text-slate-500">若外部同步失败，缺陷仍保存在平台内并记录同步错误，可稍后重试。</span>
            </span>
          </label>
          {localError ? (
            <p role="alert" className="rounded-control border border-danger/30 bg-danger/[0.08] px-3 py-2 text-[12.5px] text-red-300">
              {localError}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={submitting}>
              取消
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Bug className="h-4 w-4" />}
              {submitting ? '提交中…' : '保存缺陷'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
