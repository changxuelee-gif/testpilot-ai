'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { AlertTriangle, ArrowLeft, Clock, Loader2, Lock, RefreshCw, Send, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/input';
import { AdminError, AdminLoading, Pill, SELECT_CLASS, TEXTAREA_CLASS } from '@/components/domain/admin-ui';
import { cn } from '@/lib/utils';
import { PRIORITY_LABELS, TICKET_CATEGORIES, TICKET_CATEGORY_LABELS, TICKET_PRIORITIES, TICKET_STATUSES, TICKET_STATUS_LABELS } from '@/lib/sla';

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
  firstRespondedAt: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  team: { id: string; name: string } | null;
  creator: { id: string; name: string; email: string };
  assignee: { id: string; name: string; email: string } | null;
  sla: { responseDue: string | null; resolveDue: string | null; responseBreached: boolean; resolveBreached: boolean; overdue: boolean };
  messages: Array<{
    id: string;
    authorType: string;
    isInternal: boolean;
    body: string;
    createdAt: string;
    author: { id: string; name: string; email: string } | null;
  }>;
}

interface AdminUserOption {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
  isPlatformAdmin: boolean;
}

function fmt(value?: string | null) {
  if (!value) return '-';
  return new Date(value).toLocaleString('zh-CN', { hour12: false });
}

function statusTone(status: string): 'amber' | 'blue' | 'violet' | 'green' | 'muted' {
  if (status === 'OPEN') return 'amber';
  if (status === 'IN_PROGRESS') return 'blue';
  if (status === 'WAITING_USER') return 'violet';
  if (status === 'RESOLVED') return 'green';
  return 'muted';
}

export default function AdminTicketDetailPage({ params }: { params: { id: string } }) {
  const [ticket, setTicket] = useState<TicketDetail | null>(null);
  const [admins, setAdmins] = useState<AdminUserOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [meta, setMeta] = useState({ status: '', priority: '', category: '', assigneeId: '' });
  const [savingMeta, setSavingMeta] = useState(false);
  const [reply, setReply] = useState('');
  const [internal, setInternal] = useState(false);
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ticketRes, usersRes] = await Promise.all([
        fetch(`/api/admin/tickets/${params.id}`, { cache: 'no-store' }),
        fetch('/api/admin/users?pageSize=100', { cache: 'no-store' }),
      ]);
      const ticketPayload = (await ticketRes.json()) as { data?: TicketDetail; error?: { message?: string } };
      const usersPayload = (await usersRes.json()) as { data?: AdminUserOption[] };
      if (!ticketRes.ok) {
        setError(ticketPayload.error?.message || '加载工单失败');
        return;
      }
      const data = ticketPayload.data || null;
      setTicket(data);
      if (data) {
        setMeta({ status: data.status, priority: data.priority, category: data.category, assigneeId: data.assignee?.id || '' });
      }
      setAdmins((usersPayload.data || []).filter((user) => user.isPlatformAdmin && user.isActive));
    } catch {
      setError('加载工单失败，请检查网络');
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveMeta() {
    if (!ticket) return;
    setSavingMeta(true);
    try {
      const response = await fetch(`/api/admin/tickets/${ticket.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: meta.status,
          priority: meta.priority,
          category: meta.category,
          assigneeId: meta.assigneeId || null,
        }),
      });
      const payload = (await response.json()) as { data?: TicketDetail; error?: { message?: string } };
      if (!response.ok) {
        toast.error(payload.error?.message || '更新工单失败');
        return;
      }
      toast.success('工单信息已更新');
      await load();
    } catch {
      toast.error('保存失败，请稍后重试');
    } finally {
      setSavingMeta(false);
    }
  }

  async function sendReply(event: React.FormEvent) {
    event.preventDefault();
    if (!ticket) return;
    if (reply.trim().length < 1) {
      toast.error('请输入回复内容');
      return;
    }
    setSending(true);
    try {
      const response = await fetch(`/api/admin/tickets/${ticket.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: reply.trim(), isInternal: internal }),
      });
      const payload = (await response.json()) as { error?: { message?: string } };
      if (!response.ok) {
        toast.error(payload.error?.message || '发送失败');
        return;
      }
      toast.success(internal ? '内部备注已添加' : '公开回复已发送，并邮件通知客户');
      setReply('');
      setInternal(false);
      await load();
    } catch {
      toast.error('发送失败，请稍后重试');
    } finally {
      setSending(false);
    }
  }

  if (loading && !ticket) return <AdminLoading />;
  if (error && !ticket) {
    return (
      <div className="space-y-4">
        <AdminError message={error} onRetry={() => void load()} />
        <Link href="/admin/tickets">
          <Button variant="secondary" size="sm">
            <ArrowLeft /> 返回工单列表
          </Button>
        </Link>
      </div>
    );
  }
  if (!ticket) return null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/admin/tickets" className="inline-flex items-center gap-1.5 text-[12.5px] text-muted hover:text-ink">
          <ArrowLeft className="h-3.5 w-3.5" /> 返回工单列表
        </Link>
        <Button variant="outline" size="sm" onClick={() => void load()}>
          <RefreshCw /> 刷新
        </Button>
      </div>

      <div className="rounded-card border border-line bg-card p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[12px] text-muted">{ticket.ticketNo}</span>
          <Pill tone={statusTone(ticket.status)}>{ticket.statusLabel || TICKET_STATUS_LABELS[ticket.status]}</Pill>
          <Pill tone={ticket.priority === 'URGENT' ? 'red' : ticket.priority === 'HIGH' ? 'amber' : 'muted'}>
            {ticket.priorityLabel || PRIORITY_LABELS[ticket.priority]}优先级
          </Pill>
          <Pill tone="muted">{ticket.categoryLabel || TICKET_CATEGORY_LABELS[ticket.category]}</Pill>
          {ticket.sla.overdue ? (
            <Pill tone="red">
              <AlertTriangle className="h-3 w-3" /> SLA 已逾期
            </Pill>
          ) : (
            <Pill tone="green">SLA 正常</Pill>
          )}
        </div>
        <h1 className="mt-2 text-[19px] font-semibold text-ink">{ticket.subject}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-muted">
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" /> 创建 {fmt(ticket.createdAt)}
          </span>
          <span>首次响应 {fmt(ticket.firstRespondedAt)}</span>
          <span>解决 {fmt(ticket.resolvedAt)}</span>
          <span>
            客户：{ticket.creator?.name}（{ticket.creator?.email}）
          </span>
          <span>团队：{ticket.team?.name || '-'}</span>
        </div>
        <div className="mt-3 grid gap-2 rounded-control border border-line bg-sidebar/30 p-3 text-[12px] sm:grid-cols-2">
          <div>
            <span className="text-muted">首次响应 SLA：</span>
            <span className={ticket.sla.responseBreached ? 'text-red-300' : 'text-slate-200'}>{fmt(ticket.sla.responseDue)}</span>
            {ticket.sla.responseBreached ? <span className="ml-1.5 text-red-300">已超时</span> : null}
          </div>
          <div>
            <span className="text-muted">解决时限 SLA：</span>
            <span className={ticket.sla.resolveBreached ? 'text-red-300' : 'text-slate-200'}>{fmt(ticket.sla.resolveDue)}</span>
            {ticket.sla.resolveBreached ? <span className="ml-1.5 text-red-300">已超时</span> : null}
          </div>
        </div>
        <p className="mt-4 whitespace-pre-line text-[13px] leading-relaxed text-slate-200">{ticket.description}</p>
        {ticket.attachments.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {ticket.attachments.map((item) => (
              <a key={item.url} href={item.url} target="_blank" rel="noopener noreferrer" className="rounded border border-line px-2 py-1 text-[11.5px] text-blue-300">
                {item.name}
              </a>
            ))}
          </div>
        ) : null}
        {ticket.satisfaction ? (
          <div className="mt-4 rounded-control border border-line bg-sidebar/30 p-3">
            <div className="text-[12px] font-medium text-ink">客户满意度评价</div>
            <div className="mt-1 flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((value) => (
                <Star key={value} className={cn('h-4 w-4', value <= (ticket.satisfaction || 0) ? 'fill-amber-400 text-amber-400' : 'text-slate-600')} />
              ))}
              <span className="ml-1 text-[12px] text-muted">{ticket.satisfaction} / 5</span>
            </div>
            {ticket.satisfactionComment ? <p className="mt-1 text-[12px] text-muted">{ticket.satisfactionComment}</p> : null}
          </div>
        ) : null}
      </div>

      <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
        <div className="rounded-card border border-line bg-card p-5">
          <div className="text-[14px] font-medium text-ink">工单属性与指派</div>
          <div className="mt-4 space-y-3">
            <div>
              <Label htmlFor="admin-ticket-status">状态</Label>
              <select id="admin-ticket-status" value={meta.status} onChange={(e) => setMeta((prev) => ({ ...prev, status: e.target.value }))} className={SELECT_CLASS + ' w-full'}>
                {TICKET_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {TICKET_STATUS_LABELS[status] || status}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="admin-ticket-priority">优先级</Label>
              <select id="admin-ticket-priority" value={meta.priority} onChange={(e) => setMeta((prev) => ({ ...prev, priority: e.target.value }))} className={SELECT_CLASS + ' w-full'}>
                {TICKET_PRIORITIES.map((priority) => (
                  <option key={priority} value={priority}>
                    {PRIORITY_LABELS[priority] || priority}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="admin-ticket-category">分类</Label>
              <select id="admin-ticket-category" value={meta.category} onChange={(e) => setMeta((prev) => ({ ...prev, category: e.target.value }))} className={SELECT_CLASS + ' w-full'}>
                {TICKET_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {TICKET_CATEGORY_LABELS[category] || category}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="admin-ticket-assignee">指派处理人（平台管理员）</Label>
              <select id="admin-ticket-assignee" value={meta.assigneeId} onChange={(e) => setMeta((prev) => ({ ...prev, assigneeId: e.target.value }))} className={SELECT_CLASS + ' w-full'}>
                <option value="">未指派</option>
                {admins.map((admin) => (
                  <option key={admin.id} value={admin.id}>
                    {admin.name}（{admin.email}）
                  </option>
                ))}
              </select>
            </div>
            <Button className="w-full" disabled={savingMeta} onClick={() => void saveMeta()}>
              {savingMeta ? <Loader2 className="animate-spin" /> : null} {savingMeta ? '保存中…' : '保存工单属性'}
            </Button>
            <p className="text-[11px] leading-relaxed text-muted">状态变更为已解决/已关闭将记录解决时间；重新打开将清除解决时间。状态变更会邮件通知客户。</p>
          </div>
        </div>

        <div className="rounded-card border border-line bg-card">
          <div className="border-b border-line px-5 py-3.5 text-[14px] font-medium text-ink">沟通记录与内部备注（{ticket.messages.length}）</div>
          <div className="space-y-4 p-5">
            {ticket.messages.length === 0 ? <div className="text-[12.5px] text-muted">暂无消息</div> : null}
            {ticket.messages.map((message) => (
              <div key={message.id} className={cn('rounded-card border px-3.5 py-2.5', message.isInternal ? 'border-amber-500/35 bg-amber-500/5' : message.authorType === 'STAFF' ? 'border-brand/30 bg-brand/10' : 'border-line bg-sidebar/50')}>
                <div className="mb-1 flex flex-wrap items-center gap-2 text-[11.5px] text-muted">
                  <span className="text-slate-300">{message.author?.name || (message.authorType === 'SYSTEM' ? '系统' : '用户')}</span>
                  <span className="rounded border border-line px-1.5 py-px text-[10.5px]">{message.isInternal ? '内部备注' : message.authorType === 'STAFF' ? '平台支持' : message.authorType === 'SYSTEM' ? '系统' : '客户'}</span>
                  {message.isInternal ? <Lock className="h-3 w-3 text-amber-300" /> : null}
                  <span>{fmt(message.createdAt)}</span>
                </div>
                <p className="whitespace-pre-line text-[13px] leading-relaxed text-slate-200">{message.body}</p>
              </div>
            ))}
          </div>
          <form onSubmit={sendReply} className="border-t border-line p-5">
            <Label htmlFor="admin-ticket-reply">回复客户 / 添加内部备注</Label>
            <textarea id="admin-ticket-reply" rows={5} value={reply} onChange={(e) => setReply(e.target.value)} className={TEXTAREA_CLASS + ' mt-1.5'} placeholder={internal ? '仅平台管理员可见的内部备注，不会通知客户' : '公开回复，将通过邮件与站内工单通知客户'} />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-[12.5px] text-slate-300">
                <input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} className="h-4 w-4 rounded border-line bg-card" />
                内部备注（不邮件通知客户）
              </label>
              <Button type="submit" disabled={sending}>
                {sending ? <Loader2 className="animate-spin" /> : <Send />} {sending ? '发送中…' : internal ? '保存内部备注' : '发送公开回复'}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
