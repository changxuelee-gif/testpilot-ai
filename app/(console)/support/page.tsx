'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { AlertTriangle, ArrowRight, Clock, Loader2, PlusCircle, RefreshCw, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import {
  PRIORITY_LABELS,
  TICKET_CATEGORIES,
  TICKET_CATEGORY_LABELS,
  TICKET_PRIORITIES,
  TICKET_STATUS_LABELS,
} from '@/lib/sla';

interface TicketRow {
  id: string;
  ticketNo: string;
  subject: string;
  category: string;
  categoryLabel?: string;
  priority: string;
  priorityLabel: string;
  status: string;
  statusLabel: string;
  creator: { id: string; name: string; email: string };
  assignee: { id: string; name: string; email: string } | null;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
  sla: {
    responseDue: string | null;
    resolveDue: string | null;
    responseBreached: boolean;
    resolveBreached: boolean;
    overdue: boolean;
  };
}

const STATUS_STYLES: Record<string, string> = {
  OPEN: 'border-amber-500/30 bg-amber-500/10 text-amber-200',
  IN_PROGRESS: 'border-blue-500/30 bg-blue-500/10 text-blue-200',
  WAITING_USER: 'border-violet-500/30 bg-violet-500/10 text-violet-200',
  RESOLVED: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200',
  CLOSED: 'border-line bg-sidebar/60 text-muted',
};

const PRIORITY_STYLES: Record<string, string> = {
  URGENT: 'text-red-300',
  HIGH: 'text-amber-300',
  NORMAL: 'text-slate-300',
  LOW: 'text-muted',
};

const FILTERS = ['', 'OPEN', 'IN_PROGRESS', 'WAITING_USER', 'RESOLVED', 'CLOSED'];

export default function SupportPage() {
  const router = useRouter();
  const [tickets, setTickets] = useState<TicketRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ subject: '', category: 'GENERAL', priority: 'NORMAL', description: '' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const query = statusFilter ? `?status=${statusFilter}` : '';
      const response = await fetch(`/api/support/tickets${query}`, { cache: 'no-store' });
      const payload = (await response.json()) as {
        data?: TicketRow[];
        total?: number;
        error?: { message?: string };
      };
      if (!response.ok) {
        toast.error(payload.error?.message || '加载工单失败');
        return;
      }
      setTickets(payload.data || []);
      setTotal(payload.total || 0);
    } catch {
      toast.error('加载工单失败，请检查网络');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  async function submitTicket(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (form.subject.trim().length < 4) return setError('主题至少 4 个字符');
    if (form.description.trim().length < 10) return setError('问题描述至少 10 个字符');
    setSubmitting(true);
    try {
      const response = await fetch('/api/support/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: form.subject.trim(),
          category: form.category,
          priority: form.priority,
          description: form.description.trim(),
        }),
      });
      const payload = (await response.json()) as { data?: { id: string; ticketNo: string }; error?: { message?: string; details?: Array<{ message: string }> } };
      if (!response.ok) {
        setError(payload.error?.details?.[0]?.message || payload.error?.message || '提交工单失败');
        return;
      }
      toast.success(`工单 ${payload.data?.ticketNo || ''} 已创建，我们将按 SLA 时限响应`);
      setCreating(false);
      setForm({ subject: '', category: 'GENERAL', priority: 'NORMAL', description: '' });
      if (payload.data?.id) {
        router.push(`/support/${payload.data.id}`);
        return;
      }
      await load();
    } catch {
      setError('提交失败，请稍后重试');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold text-ink">支持与 SLA</h1>
          <p className="mt-1 text-[12.5px] text-muted">
            提交与跟踪技术支持工单，按优先级承诺首次响应与解决时限。查看{' '}
            <Link href="/sla" className="text-blue-300 hover:text-cyan-300">
              服务等级协议（SLA）
            </Link>{' '}
            与{' '}
            <Link href="/status" className="text-blue-300 hover:text-cyan-300">
              服务状态
            </Link>
            。
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => void load()}>
            <RefreshCw /> 刷新
          </Button>
          <Button size="sm" onClick={() => setCreating((value) => !value)}>
            <PlusCircle /> {creating ? '收起表单' : '新建工单'}
          </Button>
        </div>
      </div>

      {creating ? (
        <form onSubmit={submitTicket} className="rounded-card border border-line bg-card p-5">
          <div className="flex items-center gap-2 text-[14px] font-medium text-ink">
            <ShieldCheck className="h-4 w-4 text-cyan-300" /> 新建支持工单
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label htmlFor="ticket-subject">主题</Label>
              <Input
                id="ticket-subject"
                value={form.subject}
                onChange={(e) => setForm((prev) => ({ ...prev, subject: e.target.value }))}
                placeholder="简要描述问题，例如：执行 API 任务时返回 401 错误"
                maxLength={120}
              />
            </div>
            <div>
              <Label htmlFor="ticket-category">问题分类</Label>
              <select
                id="ticket-category"
                value={form.category}
                onChange={(e) => setForm((prev) => ({ ...prev, category: e.target.value }))}
                className="h-9 w-full rounded-control border border-line bg-card px-3 text-[13px] text-ink outline-none focus:border-brand"
              >
                {TICKET_CATEGORIES.map((item) => (
                  <option key={item} value={item}>
                    {TICKET_CATEGORY_LABELS[item]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="ticket-priority">优先级</Label>
              <select
                id="ticket-priority"
                value={form.priority}
                onChange={(e) => setForm((prev) => ({ ...prev, priority: e.target.value }))}
                className="h-9 w-full rounded-control border border-line bg-card px-3 text-[13px] text-ink outline-none focus:border-brand"
              >
                {TICKET_PRIORITIES.map((item) => (
                  <option key={item} value={item}>
                    {PRIORITY_LABELS[item]}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="ticket-description">问题描述（至少 10 个字符）</Label>
              <textarea
                id="ticket-description"
                rows={6}
                value={form.description}
                onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                placeholder="请描述复现步骤、期望结果、实际结果与相关任务/项目链接，便于我们快速定位。"
                className="w-full rounded-control border border-line bg-card px-3 py-2 text-[13px] leading-relaxed text-ink outline-none placeholder:text-slate-600 focus:border-brand"
              />
            </div>
          </div>
          <p className="mt-2 text-[11.5px] text-muted">提交后系统会按优先级计算首次响应与解决时限，并通过邮件通知你与平台支持人员。</p>
          {error ? (
            <div role="alert" className="mt-3 rounded-control border border-danger/35 bg-danger/10 px-3 py-2 text-[12.5px] text-red-200">
              {error}
            </div>
          ) : null}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button type="submit" disabled={submitting}>
              {submitting ? <Loader2 className="animate-spin" /> : <PlusCircle />} {submitting ? '提交中…' : '提交工单'}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setCreating(false)}>
              取消
            </Button>
          </div>
        </form>
      ) : null}

      <div className="flex flex-wrap items-center gap-1.5">
        {FILTERS.map((item) => (
          <button
            key={item || 'ALL'}
            type="button"
            onClick={() => setStatusFilter(item)}
            className={cn(
              'rounded-control border px-3 py-1.5 text-[12px] transition-colors',
              statusFilter === item
                ? 'border-brand/50 bg-brand/15 text-blue-100'
                : 'border-line bg-card text-muted hover:text-ink',
            )}
          >
            {item ? TICKET_STATUS_LABELS[item] : '全部'}
          </button>
        ))}
        <span className="ml-auto text-[12px] text-muted">共 {total} 个工单</span>
      </div>

      {loading ? (
        <div className="space-y-2">
          {[0, 1, 2].map((item) => (
            <div key={item} className="h-20 animate-pulse rounded-card bg-hover/60" />
          ))}
        </div>
      ) : tickets.length === 0 ? (
        <div className="rounded-card border border-line bg-card p-8 text-center">
          <div className="text-[14px] font-medium text-ink">暂无工单</div>
          <p className="mt-1 text-[12.5px] text-muted">遇到问题可点击右上角「新建工单」，我们将按 SLA 时限响应。</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-card border border-line bg-card">
          <ul className="divide-y divide-line">
            {tickets.map((ticket) => (
              <li key={ticket.id}>
                <Link href={`/support/${ticket.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3.5 transition-colors hover:bg-hover/50 sm:px-5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11.5px] text-muted">{ticket.ticketNo}</span>
                      <span className={cn('rounded-full border px-2 py-0.5 text-[11px]', STATUS_STYLES[ticket.status] || 'border-line')}>
                        {ticket.statusLabel || TICKET_STATUS_LABELS[ticket.status] || ticket.status}
                      </span>
                      <span className={cn('text-[11.5px]', PRIORITY_STYLES[ticket.priority] || '')}>
                        {ticket.priorityLabel || PRIORITY_LABELS[ticket.priority]}优先级
                      </span>
                      {ticket.sla?.overdue ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-red-500/30 bg-red-500/10 px-2 py-0.5 text-[11px] text-red-200">
                          <AlertTriangle className="h-3 w-3" /> SLA 已逾期
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-1 truncate text-[13.5px] font-medium text-ink">{ticket.subject}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11.5px] text-muted">
                      <span>创建人：{ticket.creator?.name || '-'}</span>
                      <span>回复：{ticket.messageCount} 条</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" /> 更新于 {new Date(ticket.updatedAt).toLocaleString('zh-CN', { hour12: false })}
                      </span>
                      {ticket.sla?.resolveDue ? <span>解决时限：{new Date(ticket.sla.resolveDue).toLocaleString('zh-CN', { hour12: false })}</span> : null}
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-slate-500" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
