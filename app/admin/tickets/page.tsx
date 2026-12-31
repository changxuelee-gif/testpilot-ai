'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowRight, Clock, RefreshCw, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AdminEmpty, AdminError, AdminHeader, AdminLoading, Pill, SELECT_CLASS, TABLE_CLASS, TD_CLASS, TH_CLASS, THEAD_CLASS } from '@/components/domain/admin-ui';
import { PRIORITY_LABELS, TICKET_CATEGORY_LABELS, TICKET_PRIORITIES, TICKET_STATUS_LABELS, TICKET_STATUSES } from '@/lib/sla';

interface TicketRow {
  id: string;
  ticketNo: string;
  subject: string;
  category: string;
  priority: string;
  priorityLabel: string;
  status: string;
  statusLabel: string;
  team: { id: string; name: string } | null;
  creator: { id: string; name: string; email: string };
  assignee: { id: string; name: string; email: string } | null;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
  sla: { responseDue: string | null; resolveDue: string | null; responseBreached: boolean; resolveBreached: boolean; overdue: boolean };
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

export default function AdminTicketsPage() {
  const [tickets, setTickets] = useState<TicketRow[]>([]);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [query, setQuery] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ pageSize: '50' });
      if (statusFilter) params.set('status', statusFilter);
      if (priorityFilter) params.set('priority', priorityFilter);
      if (appliedQuery) params.set('q', appliedQuery);
      const response = await fetch(`/api/admin/tickets?${params.toString()}`, { cache: 'no-store' });
      const payload = (await response.json()) as { data?: TicketRow[]; total?: number; error?: { message?: string } };
      if (!response.ok) {
        setError(payload.error?.message || '加载工单失败');
        return;
      }
      setTickets(payload.data || []);
      setTotal(payload.total || 0);
    } catch {
      setError('加载工单失败，请检查网络');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, priorityFilter, appliedQuery]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-5">
      <AdminHeader
        title="客服工单"
        description="查看并处理客户支持工单，按 SLA 时限跟进首次响应与解决进度，支持指派平台管理员、公开回复与内部备注。"
        actions={
          <Button variant="outline" size="sm" onClick={() => void load()}>
            <RefreshCw /> 刷新
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={SELECT_CLASS + ' h-8 text-[12px]'}>
          <option value="">全部状态</option>
          {TICKET_STATUSES.map((status) => (
            <option key={status} value={status}>
              {TICKET_STATUS_LABELS[status] || status}
            </option>
          ))}
        </select>
        <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} className={SELECT_CLASS + ' h-8 text-[12px]'}>
          <option value="">全部优先级</option>
          {TICKET_PRIORITIES.map((priority) => (
            <option key={priority} value={priority}>
              {PRIORITY_LABELS[priority] || priority}
            </option>
          ))}
        </select>
        <form
          className="flex items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            setAppliedQuery(query.trim());
          }}
        >
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="工单号 / 主题 / 邮箱 / 团队" className="h-8 w-[240px] text-[12px]" />
          <Button type="submit" variant="secondary" size="sm">
            <Search /> 搜索
          </Button>
        </form>
        <span className="ml-auto text-[12px] text-muted">共 {total} 个工单</span>
      </div>

      {error ? <AdminError message={error} onRetry={() => void load()} /> : null}

      <div className="rounded-card border border-line bg-card">
        {loading ? (
          <AdminLoading />
        ) : tickets.length === 0 ? (
          <AdminEmpty>暂无符合条件的工单</AdminEmpty>
        ) : (
          <div className="overflow-x-auto">
            <table className={TABLE_CLASS}>
              <thead className={THEAD_CLASS}>
                <tr>
                  <th className={TH_CLASS}>工单</th>
                  <th className={TH_CLASS}>客户 / 团队</th>
                  <th className={TH_CLASS}>优先级</th>
                  <th className={TH_CLASS}>状态</th>
                  <th className={TH_CLASS}>处理人</th>
                  <th className={TH_CLASS}>SLA</th>
                  <th className={TH_CLASS}>操作</th>
                </tr>
              </thead>
              <tbody>
                {tickets.map((ticket) => (
                  <tr key={ticket.id} className="border-t border-line align-top">
                    <td className={TD_CLASS}>
                      <Link href={`/admin/tickets/${ticket.id}`} className="text-[13px] font-medium text-ink hover:text-blue-200">
                        {ticket.subject}
                      </Link>
                      <div className="mt-0.5 text-[11px] text-muted">
                        {ticket.ticketNo} · {TICKET_CATEGORY_LABELS[ticket.category] || ticket.category} · {ticket.messageCount} 条消息
                      </div>
                      <div className="mt-0.5 text-[11px] text-muted">创建于 {fmt(ticket.createdAt)}</div>
                    </td>
                    <td className={TD_CLASS}>
                      <div className="text-[12px] text-slate-300">{ticket.creator?.name || '-'}</div>
                      <div className="text-[11px] text-muted">{ticket.creator?.email || '-'}</div>
                      <div className="mt-0.5 text-[11px] text-muted">{ticket.team?.name || '-'}</div>
                    </td>
                    <td className={TD_CLASS}>
                      <span className={ticket.priority === 'URGENT' ? 'text-red-300' : ticket.priority === 'HIGH' ? 'text-amber-300' : 'text-slate-300'}>
                        {ticket.priorityLabel || PRIORITY_LABELS[ticket.priority] || ticket.priority}
                      </span>
                    </td>
                    <td className={TD_CLASS}>
                      <Pill tone={statusTone(ticket.status)}>{ticket.statusLabel || TICKET_STATUS_LABELS[ticket.status] || ticket.status}</Pill>
                    </td>
                    <td className={TD_CLASS + ' text-[12px] text-slate-300'}>{ticket.assignee?.name || <span className="text-muted">未指派</span>}</td>
                    <td className={TD_CLASS}>
                      {ticket.sla.overdue ? (
                        <Pill tone="red">
                          <AlertTriangle className="h-3 w-3" /> 已逾期
                        </Pill>
                      ) : (
                        <Pill tone="green">正常</Pill>
                      )}
                      <div className="mt-1 text-[11px] text-muted">
                        <div className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" /> 响应 {fmt(ticket.sla.responseDue)}
                        </div>
                      </div>
                      <div className="mt-0.5 text-[11px] text-muted">解决 {fmt(ticket.sla.resolveDue)}</div>
                    </td>
                    <td className={TD_CLASS}>
                      <Link href={`/admin/tickets/${ticket.id}`}>
                        <Button size="sm" variant="secondary">
                          处理 <ArrowRight />
                        </Button>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
