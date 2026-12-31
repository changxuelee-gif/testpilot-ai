'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { AlertTriangle, ArrowLeft, CheckCircle2, Clock, Loader2, MessageSquare, RefreshCw, Send, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { PRIORITY_LABELS, TICKET_CATEGORY_LABELS, TICKET_STATUS_LABELS } from '@/lib/sla';

interface TicketDetail {
  id: string;
  ticketNo: string;
  subject: string;
  category: string;
  categoryLabel: string;
  priority: string;
  priorityLabel: string;
  status: string;
  statusLabel: string;
  description: string;
  attachments: Array<{ name: string; url: string }>;
  satisfaction: number | null;
  satisfactionComment: string | null;
  createdAt: string;
  resolvedAt: string | null;
  sla: {
    responseDue: string | null;
    resolveDue: string | null;
    responseBreached: boolean;
    resolveBreached: boolean;
    overdue: boolean;
  };
  canReply: boolean;
  canClose: boolean;
  canRate: boolean;
  creator: { id: string; name: string; email: string };
  assignee: { id: string; name: string; email: string } | null;
  messages: Array<{
    id: string;
    authorType: string;
    body: string;
    createdAt: string;
    author: { id: string; name: string } | null;
  }>;
}

const STATUS_STYLES: Record<string, string> = {
  OPEN: 'border-amber-500/30 bg-amber-500/10 text-amber-200',
  IN_PROGRESS: 'border-blue-500/30 bg-blue-500/10 text-blue-200',
  WAITING_USER: 'border-violet-500/30 bg-violet-500/10 text-violet-200',
  RESOLVED: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200',
  CLOSED: 'border-line bg-sidebar/60 text-muted',
};

function fmt(value?: string | null) {
  if (!value) return '-';
  return new Date(value).toLocaleString('zh-CN', { hour12: false });
}

export default function SupportTicketPage({ params }: { params: { id: string } }) {
  const [ticket, setTicket] = useState<TicketDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFoundError, setNotFoundError] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [rating, setRating] = useState(0);
  const [ratingComment, setRatingComment] = useState('');

  const load = useCallback(async () => {
    try {
      const response = await fetch(`/api/support/tickets/${params.id}`, { cache: 'no-store' });
      const payload = (await response.json()) as { data?: TicketDetail; error?: { message?: string } };
      if (!response.ok) {
        setNotFoundError(payload.error?.message || '无法加载工单');
        return;
      }
      setTicket(payload.data || null);
      setNotFoundError(null);
    } catch {
      setNotFoundError('无法加载工单，请检查网络');
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function sendReply(event: React.FormEvent) {
    event.preventDefault();
    if (reply.trim().length < 1) {
      toast.error('请输入回复内容');
      return;
    }
    setSending(true);
    try {
      const response = await fetch(`/api/support/tickets/${params.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: reply.trim() }),
      });
      const payload = (await response.json()) as { error?: { message?: string } };
      if (!response.ok) {
        toast.error(payload.error?.message || '发送回复失败');
        return;
      }
      setReply('');
      toast.success('回复已发送');
      await load();
    } catch {
      toast.error('发送失败，请稍后重试');
    } finally {
      setSending(false);
    }
  }

  async function closeTicket() {
    setBusy('close');
    try {
      const response = await fetch(`/api/support/tickets/${params.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'close' }),
      });
      const payload = (await response.json()) as { error?: { message?: string } };
      if (!response.ok) {
        toast.error(payload.error?.message || '关闭工单失败');
        return;
      }
      toast.success('工单已关闭');
      await load();
    } catch {
      toast.error('操作失败，请稍后重试');
    } finally {
      setBusy(null);
    }
  }

  async function submitRating() {
    if (rating < 1) {
      toast.error('请选择 1-5 星满意度');
      return;
    }
    setBusy('rate');
    try {
      const response = await fetch(`/api/support/tickets/${params.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'rate', satisfaction: rating, satisfactionComment: ratingComment.trim() || undefined }),
      });
      const payload = (await response.json()) as { error?: { message?: string } };
      if (!response.ok) {
        toast.error(payload.error?.message || '提交评价失败');
        return;
      }
      toast.success('感谢你的评价');
      await load();
    } catch {
      toast.error('提交失败，请稍后重试');
    } finally {
      setBusy(null);
    }
  }

  if (loading) {
    return (
      <div className="space-y-3">
        <div className="h-8 w-40 animate-pulse rounded bg-hover" />
        <div className="h-36 animate-pulse rounded-card bg-hover/60" />
        <div className="h-64 animate-pulse rounded-card bg-hover/60" />
      </div>
    );
  }

  if (notFoundError || !ticket) {
    return (
      <div className="rounded-card border border-line bg-card p-6">
        <div className="text-[14px] font-medium text-ink">无法查看工单</div>
        <p className="mt-1 text-[12.5px] text-muted">{notFoundError || '工单不存在或无权访问'}</p>
        <Link href="/support" className="mt-4 inline-block">
          <Button variant="secondary" size="sm">
            <ArrowLeft /> 返回工单列表
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/support" className="inline-flex items-center gap-1.5 text-[12.5px] text-muted hover:text-ink">
          <ArrowLeft className="h-3.5 w-3.5" /> 返回工单列表
        </Link>
        <Button variant="outline" size="sm" onClick={() => void load()}>
          <RefreshCw /> 刷新
        </Button>
      </div>

      <div className="rounded-card border border-line bg-card p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[12px] text-muted">{ticket.ticketNo}</span>
          <span className={cn('rounded-full border px-2 py-0.5 text-[11px]', STATUS_STYLES[ticket.status] || 'border-line')}>
            {ticket.statusLabel || TICKET_STATUS_LABELS[ticket.status] || ticket.status}
          </span>
          <span className="rounded-full border border-line px-2 py-0.5 text-[11px] text-muted">
            {ticket.categoryLabel || TICKET_CATEGORY_LABELS[ticket.category] || ticket.category}
          </span>
          <span className="rounded-full border border-line px-2 py-0.5 text-[11px] text-muted">
            {ticket.priorityLabel || PRIORITY_LABELS[ticket.priority]}优先级
          </span>
          {ticket.sla.overdue ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-red-500/30 bg-red-500/10 px-2 py-0.5 text-[11px] text-red-200">
              <AlertTriangle className="h-3 w-3" /> SLA 已逾期
            </span>
          ) : null}
        </div>
        <h1 className="mt-2 text-[19px] font-semibold text-ink">{ticket.subject}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-muted">
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" /> 创建于 {fmt(ticket.createdAt)}
          </span>
          <span>创建人：{ticket.creator?.name || '-'}</span>
          <span>处理人：{ticket.assignee?.name || '平台支持团队'}</span>
          {ticket.resolvedAt ? <span>解决于 {fmt(ticket.resolvedAt)}</span> : null}
        </div>
        <div className="mt-4 grid gap-2 rounded-control border border-line bg-sidebar/30 p-3 text-[12px] sm:grid-cols-2">
          <div>
            <span className="text-muted">首次响应 SLA：</span>
            <span className={cn(ticket.sla.responseBreached ? 'text-red-300' : 'text-slate-200')}>{fmt(ticket.sla.responseDue)}</span>
            {ticket.sla.responseBreached ? <span className="ml-1.5 text-red-300">已超时</span> : null}
          </div>
          <div>
            <span className="text-muted">解决时限 SLA：</span>
            <span className={cn(ticket.sla.resolveBreached ? 'text-red-300' : 'text-slate-200')}>{fmt(ticket.sla.resolveDue)}</span>
            {ticket.sla.resolveBreached ? <span className="ml-1.5 text-red-300">已超时</span> : null}
          </div>
        </div>
        <p className="mt-4 whitespace-pre-line text-[13px] leading-relaxed text-slate-200">{ticket.description}</p>
        {ticket.attachments.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {ticket.attachments.map((item) => (
              <a key={item.url} href={item.url} target="_blank" rel="noopener noreferrer" className="rounded border border-line px-2 py-1 text-[11.5px] text-blue-300 hover:border-brand">
                {item.name}
              </a>
            ))}
          </div>
        ) : null}
      </div>

      <div className="rounded-card border border-line bg-card">
        <div className="flex items-center gap-2 border-b border-line px-5 py-3.5 text-[14px] font-medium text-ink">
          <MessageSquare className="h-4 w-4 text-cyan-300" /> 沟通记录（{ticket.messages.length}）
        </div>
        <div className="space-y-4 p-5">
          {ticket.messages.map((message) => {
            const staff = message.authorType === 'STAFF';
            return (
              <div key={message.id} className={cn('flex flex-col', staff ? 'items-start' : 'items-end')}>
                <div className="mb-1 flex items-center gap-2 text-[11.5px] text-muted">
                  <span>{message.author?.name || (staff ? '平台支持' : '我')}</span>
                  <span className="rounded border border-line px-1.5 py-px text-[10.5px]">{staff ? '平台支持' : message.authorType === 'SYSTEM' ? '系统' : '用户'}</span>
                  <span>{fmt(message.createdAt)}</span>
                </div>
                <div
                  className={cn(
                    'max-w-[85%] whitespace-pre-line rounded-card border px-3.5 py-2.5 text-[13px] leading-relaxed',
                    staff ? 'border-brand/30 bg-brand/10 text-blue-50' : 'border-line bg-sidebar/50 text-slate-200',
                  )}
                >
                  {message.body}
                </div>
              </div>
            );
          })}
        </div>

        {ticket.canReply ? (
          <form onSubmit={sendReply} className="border-t border-line p-5">
            <Label htmlFor="ticket-reply">补充回复</Label>
            <textarea
              id="ticket-reply"
              rows={4}
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              placeholder="补充复现步骤、日志或结果确认信息…"
              className="mt-1.5 w-full rounded-control border border-line bg-card px-3 py-2 text-[13px] leading-relaxed text-ink outline-none placeholder:text-slate-600 focus:border-brand"
            />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11.5px] text-muted">回复后工单将自动转为「处理中」，平台支持将通过邮件收到提醒。</span>
              <Button type="submit" disabled={sending}>
                {sending ? <Loader2 className="animate-spin" /> : <Send />} {sending ? '发送中…' : '发送回复'}
              </Button>
            </div>
          </form>
        ) : (
          <div className="border-t border-line p-4 text-[12.5px] text-muted">工单已关闭，无法继续回复；如有新问题请重新创建工单。</div>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-card border border-line bg-card p-5">
          <div className="text-[14px] font-medium text-ink">工单操作</div>
          {ticket.canClose ? (
            <>
              <p className="mt-1.5 text-[12px] leading-relaxed text-muted">问题已解决或不再需要跟进时，可关闭工单。</p>
              <Button variant="outline" className="mt-3" disabled={busy !== null} onClick={() => void closeTicket()}>
                {busy === 'close' ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} 关闭工单
              </Button>
            </>
          ) : (
            <p className="mt-1.5 text-[12px] text-muted">工单已关闭，无需其他操作。</p>
          )}
        </div>

        <div className="rounded-card border border-line bg-card p-5">
          <div className="text-[14px] font-medium text-ink">服务满意度评价</div>
          {ticket.satisfaction ? (
            <div className="mt-2">
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((value) => (
                  <Star key={value} className={cn('h-4 w-4', value <= (ticket.satisfaction || 0) ? 'fill-amber-400 text-amber-400' : 'text-slate-600')} />
                ))}
                <span className="ml-1 text-[12px] text-muted">{ticket.satisfaction} / 5</span>
              </div>
              {ticket.satisfactionComment ? <p className="mt-2 text-[12.5px] text-slate-300">{ticket.satisfactionComment}</p> : null}
            </div>
          ) : ticket.canRate ? (
            <div className="mt-2">
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button key={value} type="button" aria-label={`评价 ${value} 星`} onClick={() => setRating(value)}>
                    <Star className={cn('h-6 w-6 transition-colors', value <= rating ? 'fill-amber-400 text-amber-400' : 'text-slate-600 hover:text-amber-300')} />
                  </button>
                ))}
                <span className="ml-1 text-[12px] text-muted">{rating > 0 ? `${rating} 星` : '点击星星评分'}</span>
              </div>
              <Input
                className="mt-3"
                value={ratingComment}
                onChange={(e) => setRatingComment(e.target.value)}
                placeholder="评价说明（可选）"
                maxLength={500}
              />
              <Button className="mt-3" size="sm" disabled={busy !== null} onClick={() => void submitRating()}>
                {busy === 'rate' ? <Loader2 className="animate-spin" /> : null} 提交评价
              </Button>
            </div>
          ) : (
            <p className="mt-1.5 text-[12px] text-muted">工单解决或关闭后可进行满意度评价。</p>
          )}
        </div>
      </div>
    </div>
  );
}
