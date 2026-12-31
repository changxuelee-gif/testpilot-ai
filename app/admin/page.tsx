'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  Headphones,
  RefreshCw,
  Server,
  ShieldAlert,
  Users,
  Wallet,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AdminEmpty, AdminError, AdminHeader, AdminLoading, Pill, TABLE_CLASS, TD_CLASS, TH_CLASS, THEAD_CLASS } from '@/components/domain/admin-ui';
import { PRIORITY_LABELS, TICKET_STATUS_LABELS } from '@/lib/sla';

interface Overview {
  counts: {
    users: number;
    teams: number;
    projects: number;
    openTickets: number;
    overdueTickets: number;
    pendingOrders: number;
    pendingOrderAmount: number;
    pendingInvoices: number;
    pendingDataRequests: number;
    activeIncidents: number;
  };
  health: {
    db: { ok: boolean; latencyMs: number; error?: string };
    redis: { configured: boolean; ok: boolean; latencyMs?: number };
    queue: { mode: string };
    email: { enabled: boolean; provider: string; realConfigured: boolean };
    ai: { enabled: boolean; model: string | null; configured: boolean };
  };
  configState: {
    icpConfigured: boolean;
    emailEnabled: boolean;
    emailRealConfigured: boolean;
    onlinePaymentEnabled: boolean;
    aiConfigured: boolean;
    redisConfigured: boolean;
  };
  recentOrders: Array<{ id: string; orderNo: string; planCode: string; amount: number; currency: string; status: string; createdAt: string; team?: { name: string } | null }>;
  recentTickets: Array<{ id: string; ticketNo: string; subject: string; priority: string; status: string; createdAt: string; creator?: { name: string; email: string } }>;
  recentAudit: Array<{ id: string; actorEmail: string | null; action: string; target: string; createdAt: string }>;
}

const ORDER_STATUS_LABELS: Record<string, string> = {
  PENDING: '待支付',
  PAID: '已支付',
  CANCELED: '已取消',
  REFUNDED: '已退款',
};

function fmt(value: string) {
  return new Date(value).toLocaleString('zh-CN', { hour12: false });
}

export default function AdminOverviewPage() {
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/admin/overview', { cache: 'no-store' });
      const payload = (await response.json()) as { data?: Overview; error?: { message?: string } };
      if (!response.ok) {
        setError(payload.error?.message || '加载平台总览失败');
        return;
      }
      setData(payload.data || null);
    } catch {
      setError('加载平台总览失败，请检查网络');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !data) return <AdminLoading />;
  if (error && !data) return <AdminError message={error} onRetry={() => void load()} />;
  if (!data) return <AdminError message="暂无数据" onRetry={() => void load()} />;

  const { counts, health, configState } = data;
  const checks: Array<{ label: string; ok: boolean; hint: string; href: string; cta: string }> = [
    { label: 'ICP 备案号', ok: configState.icpConfigured, hint: '未填写备案号时，官网页脚不会展示备案信息', href: '/admin/settings', cta: '去填写' },
    { label: '邮件服务', ok: configState.emailEnabled && configState.emailRealConfigured, hint: '当前为日志回退模式，验证码/通知不会真实发出', href: '/admin/settings', cta: '去配置' },
    { label: '在线支付通道', ok: configState.onlinePaymentEnabled, hint: '当前采用线下转账 + 管理员人工确认收款；在线支付接口为预留', href: '/admin/settings', cta: '查看' },
    { label: 'AI 模型', ok: configState.aiConfigured, hint: '未配置 API Key 时 AI 用例生成回退为规则模板', href: '/admin/settings', cta: '去配置' },
    { label: 'Redis 与队列', ok: configState.redisConfigured, hint: '未配置 REDIS_URL 时使用进程内队列与内存限流', href: '/admin/monitoring', cta: '看状态' },
  ];

  const stats = [
    { label: '注册用户', value: counts.users, icon: Users, href: '/admin/customers' },
    { label: '团队数', value: counts.teams, icon: Users, href: '/admin/customers' },
    { label: '项目数', value: counts.projects, icon: ClipboardList, href: '/admin/customers' },
    { label: '未关闭工单', value: counts.openTickets, icon: Headphones, href: '/admin/tickets', warn: counts.overdueTickets > 0, note: counts.overdueTickets > 0 ? `SLA 逾期 ${counts.overdueTickets} 个` : undefined },
    { label: '待确认订单', value: counts.pendingOrders, icon: CreditCard, href: '/admin/orders', note: `待收金额 ¥${counts.pendingOrderAmount.toFixed(2)}` },
    { label: '待处理发票', value: counts.pendingInvoices, icon: Wallet, href: '/admin/orders' },
    { label: '待处理数据请求', value: counts.pendingDataRequests, icon: ShieldAlert, href: '/admin/content' },
    { label: '进行中服务事件', value: counts.activeIncidents, icon: Activity, href: '/admin/content' },
  ];

  return (
    <div className="space-y-6">
      <AdminHeader
        title="平台总览"
        description="集中查看平台业务数据、待处理事项、系统健康与关键配置状态。"
        actions={
          <Button variant="outline" size="sm" onClick={() => void load()}>
            <RefreshCw /> 刷新
          </Button>
        }
      />
      {error ? <AdminError message={error} /> : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((item) => (
          <Link key={item.label} href={item.href} className="rounded-card border border-line bg-card p-4 transition-colors hover:border-brand/50">
            <div className="flex items-center justify-between">
              <span className="text-[12px] text-muted">{item.label}</span>
              <item.icon className="h-4 w-4 text-slate-500" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-[26px] font-semibold tabular-nums text-ink">{item.value}</span>
              {item.warn ? <Pill tone="red">逾期</Pill> : null}
            </div>
            {item.note ? <div className={item.warn ? 'mt-1 text-[11.5px] text-red-300' : 'mt-1 text-[11.5px] text-muted'}>{item.note}</div> : <div className="mt-1 text-[11.5px] text-slate-600">点击查看详情</div>}
          </Link>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.15fr_1fr]">
        <div className="rounded-card border border-line bg-card p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-[14px] font-medium text-ink">
              <Server className="h-4 w-4 text-cyan-300" /> 系统健康
            </div>
            <Link href="/admin/monitoring" className="text-[12px] text-blue-300 hover:text-cyan-300">
              监控与日志 →
            </Link>
          </div>
          <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
            {[
              { label: 'MySQL 数据库', ok: health.db.ok, detail: health.db.ok ? `正常 · ${health.db.latencyMs} ms` : `异常：${health.db.error || '连接失败'}` },
              { label: 'Redis 缓存与限流', ok: health.redis.configured ? health.redis.ok : true, detail: health.redis.configured ? (health.redis.ok ? `正常 · ${health.redis.latencyMs ?? 0} ms` : '连接异常，已回退进程内限流') : '未配置，使用进程内回退' },
              { label: '任务执行队列', ok: true, detail: health.queue.mode === 'redis' ? 'BullMQ + Redis Worker' : '进程内串行队列（开发/单机模式）' },
              { label: '邮件服务', ok: health.email.realConfigured, detail: `${health.email.provider} · ${health.email.realConfigured ? '真实 SMTP/API 投递' : '日志回退（未真实发信）'}` },
              { label: 'AI 模型', ok: health.ai.configured, detail: health.ai.configured ? `${health.ai.model || '已配置模型'} · ${health.ai.enabled ? '启用' : '已关闭（仅规则）'}` : '未配置 Key，回退规则模板' },
            ].map((item) => (
              <div key={item.label} className="flex items-start gap-2 rounded-control border border-line bg-sidebar/30 px-3 py-2.5">
                {item.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />}
                <div className="min-w-0">
                  <div className="text-[12.5px] font-medium text-ink">{item.label}</div>
                  <div className="mt-0.5 break-words text-[11.5px] text-muted">{item.detail}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-card border border-line bg-card p-5">
          <div className="text-[14px] font-medium text-ink">商业化配置检查</div>
          <p className="mt-1 text-[12px] text-muted">以下项目需在系统设置中完成配置后方可对外商业运营。</p>
          <ul className="mt-3 space-y-2">
            {checks.map((item) => (
              <li key={item.label} className="flex items-start gap-2 rounded-control border border-line bg-sidebar/30 px-3 py-2">
                {item.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[12.5px] font-medium text-ink">{item.label}</span>
                    <Pill tone={item.ok ? 'green' : 'amber'}>{item.ok ? '已就绪' : '待配置'}</Pill>
                  </div>
                  <div className="mt-0.5 text-[11.5px] leading-relaxed text-muted">{item.hint}</div>
                </div>
                <Link href={item.href} className="shrink-0 text-[12px] text-blue-300 hover:text-cyan-300">
                  {item.cta}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-card border border-line bg-card">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <span className="text-[13.5px] font-medium text-ink">最近订单</span>
            <Link href="/admin/orders" className="text-[12px] text-blue-300 hover:text-cyan-300">
              全部 →
            </Link>
          </div>
          {data.recentOrders.length === 0 ? (
            <AdminEmpty>暂无订单</AdminEmpty>
          ) : (
            <ul className="divide-y divide-line">
              {data.recentOrders.map((order) => (
                <li key={order.id} className="px-4 py-2.5 text-[12px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-ink">{order.orderNo}</span>
                    <Pill tone={order.status === 'PAID' ? 'green' : order.status === 'PENDING' ? 'amber' : 'muted'}>{ORDER_STATUS_LABELS[order.status] || order.status}</Pill>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-muted">
                    <span className="truncate">{order.team?.name || '-'} · {order.planCode}</span>
                    <span className="tabular-nums">¥{Number(order.amount).toFixed(2)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-card border border-line bg-card">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <span className="text-[13.5px] font-medium text-ink">最新工单</span>
            <Link href="/admin/tickets" className="text-[12px] text-blue-300 hover:text-cyan-300">
              全部 →
            </Link>
          </div>
          {data.recentTickets.length === 0 ? (
            <AdminEmpty>暂无工单</AdminEmpty>
          ) : (
            <ul className="divide-y divide-line">
              {data.recentTickets.map((ticket) => (
                <li key={ticket.id} className="px-4 py-2.5 text-[12px]">
                  <Link href={`/admin/tickets/${ticket.id}`} className="flex items-center justify-between gap-2 hover:text-blue-200">
                    <span className="truncate text-ink">{ticket.subject}</span>
                    <Pill tone={['RESOLVED', 'CLOSED'].includes(ticket.status) ? 'muted' : ticket.status === 'OPEN' ? 'amber' : 'blue'}>
                      {TICKET_STATUS_LABELS[ticket.status] || ticket.status}
                    </Pill>
                  </Link>
                  <div className="mt-1 flex items-center justify-between text-muted">
                    <span className="truncate">{ticket.creator?.name || '-'} · {ticket.ticketNo}</span>
                    <span>{PRIORITY_LABELS[ticket.priority] || ticket.priority}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-card border border-line bg-card">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <span className="text-[13.5px] font-medium text-ink">管理员审计</span>
            <Link href="/admin/monitoring" className="text-[12px] text-blue-300 hover:text-cyan-300">
              全部 →
            </Link>
          </div>
          {data.recentAudit.length === 0 ? (
            <AdminEmpty>暂无审计记录</AdminEmpty>
          ) : (
            <ul className="divide-y divide-line">
              {data.recentAudit.map((log) => (
                <li key={log.id} className="px-4 py-2.5 text-[12px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11.5px] text-cyan-200">{log.action}</span>
                    <span className="text-[11px] text-muted">{fmt(log.createdAt)}</span>
                  </div>
                  <div className="mt-0.5 truncate text-muted">
                    {log.actorEmail || 'system'} → {log.target}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
