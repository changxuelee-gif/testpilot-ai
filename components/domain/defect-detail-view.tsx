'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  CloudUpload,
  ExternalLink,
  Loader2,
  MessageSquare,
  Paperclip,
  RefreshCw,
  Send,
  Terminal,
} from 'lucide-react';
import { apiGet, apiSend, errorMessage } from '@/lib/client';
import {
  DEFECT_SEVERITIES,
  DEFECT_STATUSES,
  DEFECT_STATUS_LABELS,
  SEVERITY_LABELS,
} from '@/lib/constants';
import { formatDateTime, formatRelative } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { DefectMember } from '@/components/domain/defect-create-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label, Select, Textarea } from '@/components/ui/input';
import { DefectStatusBadge, PriorityBadge, SeverityBadge, TestTypeBadge } from '@/components/domain/status-badge';

export interface DefectDetail {
  id: string;
  projectId: string;
  resultId: string | null;
  title: string;
  description: string;
  reproSteps: string;
  expectedResult: string;
  actualResult: string;
  environment: string;
  severity: string;
  status: string;
  assigneeId: string | null;
  externalKey: string | null;
  externalUrl: string | null;
  externalSystem: string | null;
  syncError: string | null;
  attachments: Array<{ type?: string; name?: string; url?: string; description?: string }>;
  project: { id: string; name: string; key: string };
  assignee: { id: string; name: string; email: string } | null;
  creator: { id: string; name: string; email: string } | null;
  result: {
    id: string;
    status: string;
    category: string;
    errorMessage: string | null;
    taskId: string;
    task: { id: string; name: string };
    testCase: { id: string; title: string; priority: string } | null;
  } | null;
  comments: Array<{
    id: string;
    body: string;
    author: { id: string; name: string; email: string };
    createdAt: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

function SectionBlock({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h2 className="mb-1.5 text-[12.5px] font-semibold text-ink">{title}</h2>
      {children}
    </div>
  );
}

export function DefectDetailView({
  initialDefect,
  members,
  canWrite,
}: {
  initialDefect: DefectDetail;
  members: DefectMember[];
  canWrite: boolean;
}) {
  const router = useRouter();
  const [defect, setDefect] = React.useState<DefectDetail>(initialDefect);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [commentBody, setCommentBody] = React.useState('');
  const [commentBusy, setCommentBusy] = React.useState(false);
  const [localError, setLocalError] = React.useState<string | null>(null);

  async function refreshDefect() {
    try {
      const next = await apiGet<DefectDetail>(`/api/defects/${defect.id}`);
      setDefect(next);
    } catch (error) {
      toast.error(errorMessage(error, '刷新缺陷信息失败'));
    }
  }

  async function patch(patchBody: Record<string, unknown>, key: string, successMessage: string) {
    if (!canWrite) {
      toast.error('当前角色为只读成员，不能修改缺陷');
      return;
    }
    setBusy(key);
    try {
      await apiSend(`/api/defects/${defect.id}`, 'PATCH', patchBody);
      toast.success(successMessage);
      await refreshDefect();
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error, '更新失败'));
      await refreshDefect();
    } finally {
      setBusy(null);
    }
  }

  async function handleSync() {
    if (!canWrite) return;
    setBusy('sync');
    try {
      const result = await apiSend<{
        defect: { externalKey: string | null; externalUrl: string | null; externalSystem: string | null; syncError: string | null };
        sync: { attempted: boolean; success: boolean; system?: string; externalKey?: string; error?: string };
      }>(`/api/defects/${defect.id}/sync`, 'POST');
      if (!result.sync.attempted) {
        toast.warning('未执行外部同步', { description: result.sync.error || '请先在集成中心启用 Jira / Linear / Webhook 缺陷同步工具' });
      } else if (result.sync.success) {
        toast.success('已同步到外部系统', {
          description: result.defect.externalKey ? `${result.defect.externalSystem || ''} 单号：${result.defect.externalKey}` : undefined,
        });
      } else {
        toast.warning('外部同步失败', {
          description: result.sync.error || '平台内缺陷不受影响，可检查集成配置后重试',
        });
      }
      await refreshDefect();
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error, '同步失败，平台内缺陷不受影响'));
    } finally {
      setBusy(null);
    }
  }

  async function handleComment(event: React.FormEvent) {
    event.preventDefault();
    if (!canWrite) {
      toast.error('当前角色为只读成员，不能发表评论');
      return;
    }
    const body = commentBody.trim();
    if (!body) {
      setLocalError('评论内容不能为空');
      return;
    }
    setCommentBusy(true);
    setLocalError(null);
    try {
      await apiSend(`/api/defects/${defect.id}/comments`, 'POST', { body });
      setCommentBody('');
      toast.success('评论已发表');
      await refreshDefect();
      router.refresh();
    } catch (error) {
      const message = errorMessage(error, '发表评论失败');
      setLocalError(message);
      toast.error(message);
    } finally {
      setCommentBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <DefectStatusBadge status={defect.status} />
                <SeverityBadge severity={defect.severity} />
                {defect.result?.testCase?.priority ? <PriorityBadge priority={defect.result.testCase.priority} /> : null}
                {defect.externalKey ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-brand/30 bg-brand/10 px-2 py-0.5 text-[11.5px] text-brand-cyan">
                    <CloudUpload className="h-3 w-3" /> {defect.externalSystem || '外部系统'} · {defect.externalKey}
                  </span>
                ) : null}
              </div>
              <h1 className="mt-2 break-words text-[22px] font-semibold leading-tight tracking-[-0.01em] text-ink">{defect.title}</h1>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-muted">
                <span>
                  项目{' '}
                  <Link href={`/projects/${defect.project.id}`} className="text-brand-cyan hover:text-blue-200">
                    {defect.project.name}
                  </Link>
                </span>
                <span>创建人 {defect.creator?.name || '系统 / 已删除用户'}</span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" /> {formatDateTime(defect.createdAt)}
                </span>
                <span>最近更新 {formatRelative(defect.updatedAt)}</span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {defect.externalUrl ? (
                <a
                  href={defect.externalUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-8 items-center gap-1 rounded-control border border-brand/40 bg-brand/10 px-2.5 text-[12px] text-brand-cyan hover:bg-brand/20"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> 打开外部单
                </a>
              ) : null}
              {canWrite ? (
                <Button size="sm" variant="secondary" disabled={busy !== null} onClick={handleSync}>
                  {busy === 'sync' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />} 同步外部系统
                </Button>
              ) : null}
            </div>
          </div>
          {defect.syncError ? (
            <div role="alert" className="mt-3 flex items-start gap-2 rounded-control border border-amber-500/30 bg-amber-500/[0.08] px-3 py-2 text-[12.5px] text-amber-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>外部同步错误：{defect.syncError}。平台内缺陷已保存，可检查集成中心配置后重试同步。</span>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          <Card>
            <CardContent className="space-y-4 p-4 sm:p-5">
              <SectionBlock title="问题描述">
                <p className="whitespace-pre-wrap break-words text-[13px] leading-relaxed text-slate-200">
                  {defect.description || '暂无问题描述。'}
                </p>
              </SectionBlock>
              <SectionBlock title="复现步骤">
                <p className="whitespace-pre-wrap break-words rounded-control border border-line bg-sidebar/60 px-3 py-2.5 text-[13px] leading-relaxed text-slate-200">
                  {defect.reproSteps || '暂无复现步骤。'}
                </p>
              </SectionBlock>
              <div className="grid gap-3 sm:grid-cols-2">
                <SectionBlock title="期望结果">
                  <div className="h-full rounded-control border border-emerald-500/25 bg-emerald-500/[0.06] px-3 py-2.5 text-[12.5px] leading-relaxed text-slate-200">
                    {defect.expectedResult || '未填写'}
                  </div>
                </SectionBlock>
                <SectionBlock title="实际结果">
                  <div className="h-full rounded-control border border-danger/25 bg-danger/[0.06] px-3 py-2.5 text-[12.5px] leading-relaxed text-slate-200">
                    {defect.actualResult || '未填写'}
                  </div>
                </SectionBlock>
              </div>
              <SectionBlock title="环境与上下文">
                <p className="text-[12.5px] text-slate-200">{defect.environment || '未填写环境信息'}</p>
              </SectionBlock>
              {defect.attachments.length ? (
                <SectionBlock title="附件与链接">
                  <ul className="space-y-1.5">
                    {defect.attachments.map((item, index) => (
                      <li key={`${item.name}-${index}`} className="flex items-center gap-2 rounded-control border border-line bg-sidebar/60 px-2.5 py-1.5 text-[12.5px]">
                        <Paperclip className="h-3.5 w-3.5 shrink-0 text-muted" />
                        {item.url ? (
                          <a href={item.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand-cyan hover:text-blue-200">
                            {item.name || item.url} <ArrowUpRight className="h-3 w-3" />
                          </a>
                        ) : (
                          <span className="text-slate-200">{item.name || '附件'}</span>
                        )}
                        {item.description ? <span className="text-muted">· {item.description}</span> : null}
                      </li>
                    ))}
                  </ul>
                </SectionBlock>
              ) : null}
            </CardContent>
          </Card>

          {defect.result ? (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-1.5">
                  <Terminal className="h-4 w-4 text-brand-cyan" /> 关联的失败结果
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
                  <TestTypeBadge type={defect.result.category} />
                  <span className="font-medium text-ink">{defect.result.testCase?.title || '未关联用例'}</span>
                  {defect.result.testCase?.priority ? <PriorityBadge priority={defect.result.testCase.priority} /> : null}
                </div>
                {defect.result.errorMessage ? (
                  <p className="mt-2 rounded-control border border-danger/25 bg-danger/[0.06] px-3 py-2 text-[12.5px] leading-relaxed text-slate-200">
                    {defect.result.errorMessage}
                  </p>
                ) : null}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Link
                    href={`/tasks/${defect.result.taskId}`}
                    className="inline-flex h-8 items-center gap-1 rounded-control border border-line bg-card px-2.5 text-[12px] text-slate-200 hover:bg-hover"
                  >
                    <Terminal className="h-3.5 w-3.5" /> 查看任务：{defect.result.task.name}
                  </Link>
                  <span className="text-[12px] text-muted">结果 ID {defect.result.id}</span>
                </div>
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader className="flex flex-row items-center gap-2 pb-2">
              <CardTitle className="flex items-center gap-1.5">
                <MessageSquare className="h-4 w-4 text-brand-cyan" /> 评论与协作
              </CardTitle>
              <span className="rounded-full border border-line px-2 py-0.5 text-[11.5px] tabular-nums text-muted">{defect.comments.length}</span>
            </CardHeader>
            <CardContent className="space-y-3">
              {defect.comments.length === 0 ? (
                <p className="text-[12.5px] text-muted">暂无评论。补充定位信息、修复进度或验证结果，便于团队协作闭环。</p>
              ) : (
                <ul className="space-y-2.5">
                  {defect.comments.map((comment) => (
                    <li key={comment.id} className="rounded-control border border-line bg-sidebar/60 px-3 py-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                        <span className="font-medium text-ink">
                          {comment.author.name} <span className="ml-1 font-normal text-muted">{comment.author.email}</span>
                        </span>
                        <span className="text-muted" title={formatDateTime(comment.createdAt)}>
                          {formatRelative(comment.createdAt)}
                        </span>
                      </div>
                      <p className="mt-1.5 whitespace-pre-wrap break-words text-[12.5px] leading-relaxed text-slate-200">{comment.body}</p>
                    </li>
                  ))}
                </ul>
              )}
              <form onSubmit={handleComment} className="space-y-2">
                <Label htmlFor="defect-comment" className="sr-only">
                  发表评论
                </Label>
                <Textarea
                  id="defect-comment"
                  value={commentBody}
                  onChange={(event) => setCommentBody(event.target.value)}
                  placeholder={canWrite ? '补充复现细节、定位结论或修复验证结果…' : '只读成员不能发表评论'}
                  rows={3}
                  maxLength={2000}
                  disabled={!canWrite || commentBusy}
                />
                {localError ? (
                  <p role="alert" className="text-[12px] text-red-300">
                    {localError}
                  </p>
                ) : null}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11.5px] text-muted">{commentBody.length} / 2000</span>
                  <Button type="submit" size="sm" disabled={!canWrite || commentBusy || !commentBody.trim()}>
                    {commentBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />} 发表评论
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>

        <aside className="min-w-0 space-y-4 xl:sticky xl:top-4 xl:self-start">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle>缺陷属性</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="defect-detail-status">状态流转</Label>
                <Select
                  id="defect-detail-status"
                  value={defect.status}
                  disabled={!canWrite || busy !== null}
                  onChange={(event) => patch({ status: event.target.value }, 'status', `状态已更新为「${DEFECT_STATUS_LABELS[event.target.value] || event.target.value}」`)}
                >
                  {DEFECT_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {DEFECT_STATUS_LABELS[status]}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="defect-detail-severity">严重级别</Label>
                <Select
                  id="defect-detail-severity"
                  value={defect.severity}
                  disabled={!canWrite || busy !== null}
                  onChange={(event) => patch({ severity: event.target.value }, 'severity', `严重级别已更新为「${SEVERITY_LABELS[event.target.value] || event.target.value}」`)}
                >
                  {DEFECT_SEVERITIES.map((severity) => (
                    <option key={severity} value={severity}>
                      {SEVERITY_LABELS[severity]}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="defect-detail-assignee">指派给</Label>
                <Select
                  id="defect-detail-assignee"
                  value={defect.assigneeId || ''}
                  disabled={!canWrite || busy !== null}
                  onChange={(event) =>
                    patch(
                      { assigneeId: event.target.value || null },
                      'assignee',
                      event.target.value ? '已重新指派缺陷' : '已取消指派',
                    )
                  }
                >
                  <option value="">未指派</option>
                  {members.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.name}（{member.email || member.role || '成员'}）
                    </option>
                  ))}
                </Select>
              </div>
              {busy ? (
                <p className="flex items-center gap-1.5 text-[12px] text-muted">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> 正在保存…
                </p>
              ) : null}
              {!canWrite ? <p className="text-[12px] text-amber-300/90">当前角色只读，仅可查看缺陷与评论。</p> : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle>外部同步</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-[12.5px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted">同步状态</span>
                {defect.externalKey ? (
                  <span className="inline-flex items-center gap-1 text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" /> 已同步
                  </span>
                ) : defect.syncError ? (
                  <span className="inline-flex items-center gap-1 text-amber-300">
                    <AlertTriangle className="h-3.5 w-3.5" /> 同步失败
                  </span>
                ) : (
                  <span className="text-muted">尚未同步</span>
                )}
              </div>
              <dl className="space-y-1.5 text-[12px]">
                <div className="flex justify-between gap-2">
                  <dt className="text-muted">外部系统</dt>
                  <dd className="text-slate-200">{defect.externalSystem || '—'}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted">外部单号</dt>
                  <dd className="text-slate-200">{defect.externalKey || '—'}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted">同步错误</dt>
                  <dd className={cn('max-w-[200px] break-words text-right', defect.syncError ? 'text-amber-300' : 'text-slate-200')}>
                    {defect.syncError || '—'}
                  </dd>
                </div>
              </dl>
              <p className="text-[11.5px] leading-relaxed text-muted">
                在集成中心配置并启用 Jira / Linear / 通用 Webhook 后，可在此将缺陷同步为外部工单并保存外部单号。
              </p>
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}
