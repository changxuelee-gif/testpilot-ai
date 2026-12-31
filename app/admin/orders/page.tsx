'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { CheckCircle2, Loader2, Receipt, RefreshCw, Search, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AdminEmpty, AdminError, AdminHeader, AdminLoading, Pill, SELECT_CLASS, TABLE_CLASS, TD_CLASS, TH_CLASS, THEAD_CLASS } from '@/components/domain/admin-ui';

interface InvoiceRow {
  id: string;
  invoiceNo: string;
  orderId: string;
  title: string;
  taxNo: string | null;
  email: string | null;
  amount: number;
  status: string;
  invoiceUrl: string | null;
  remark: string | null;
  issuedAt: string | null;
  createdAt: string;
  order?: { orderNo: string; planCode: string; billingCycle: string; currency: string; team?: { id: string; name: string } };
}

interface OrderRow {
  id: string;
  orderNo: string;
  planCode: string;
  billingCycle: string;
  amount: number;
  currency: string;
  status: string;
  paymentReference: string | null;
  paidAt: string | null;
  invoiceTitle: string | null;
  invoiceTaxNo: string | null;
  invoiceEmail: string | null;
  remark: string | null;
  createdAt: string;
  plan?: { code: string; name: string };
  invoices: InvoiceRow[];
  team: { id: string; name: string; slug: string; plan: string; owner?: { name: string; email: string } | null };
}

const ORDER_STATUS: Record<string, string> = { PENDING: '待支付 / 待确认', PAID: '已支付', CANCELED: '已取消', REFUNDED: '已退款' };
const INVOICE_STATUS: Record<string, string> = { REQUESTED: '申请中', ISSUED: '已开具', REJECTED: '已驳回' };

function fmt(value?: string | null) {
  if (!value) return '-';
  return new Date(value).toLocaleString('zh-CN', { hour12: false });
}

function orderTone(status: string): 'green' | 'amber' | 'muted' | 'red' {
  if (status === 'PAID') return 'green';
  if (status === 'PENDING') return 'amber';
  if (status === 'REFUNDED') return 'red';
  return 'muted';
}

function invoiceTone(status: string): 'green' | 'amber' | 'red' {
  if (status === 'ISSUED') return 'green';
  if (status === 'REQUESTED') return 'amber';
  return 'red';
}

export default function AdminOrdersPage() {
  const [tab, setTab] = useState<'orders' | 'invoices'>('orders');
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [query, setQuery] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ pageSize: '50' });
      if (statusFilter) params.set('status', statusFilter);
      if (appliedQuery) params.set('q', appliedQuery);
      const [ordersRes, invoicesRes] = await Promise.all([
        fetch(`/api/admin/orders?${params.toString()}`, { cache: 'no-store' }),
        fetch(`/api/admin/invoices?${params.toString()}`, { cache: 'no-store' }),
      ]);
      const ordersPayload = (await ordersRes.json()) as { data?: OrderRow[]; error?: { message?: string } };
      const invoicesPayload = (await invoicesRes.json()) as { data?: InvoiceRow[]; error?: { message?: string } };
      if (!ordersRes.ok || !invoicesRes.ok) {
        setError(ordersPayload.error?.message || invoicesPayload.error?.message || '加载订单数据失败');
        return;
      }
      setOrders(ordersPayload.data || []);
      setInvoices(invoicesPayload.data || []);
    } catch {
      setError('加载订单数据失败，请检查网络');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, appliedQuery]);

  useEffect(() => {
    void load();
  }, [load]);

  async function orderAction(order: OrderRow, action: 'confirm' | 'cancel' | 'refund') {
    let payload: Record<string, unknown> = { action };
    if (action === 'confirm') {
      if (!window.confirm(`确认已收到订单 ${order.orderNo} 的款项 ¥${Number(order.amount).toFixed(2)} 吗？确认后团队将立即开通/续期套餐并发送通知邮件。`)) return;
      const reference = window.prompt('请输入收款流水号 / 凭证编号（可留空）', order.paymentReference || '');
      if (reference === null) return;
      if (reference.trim()) payload = { ...payload, paymentReference: reference.trim() };
    } else if (action === 'cancel') {
      if (!window.confirm(`确定取消待支付订单 ${order.orderNo} 吗？`)) return;
      const remark = window.prompt('取消原因（可选）', '');
      if (remark) payload = { ...payload, remark };
    } else {
      if (!window.confirm(`确定将订单 ${order.orderNo} 标记为已退款吗？若该团队当前套餐来自此订单，将回退为 FREE。`)) return;
      const remark = window.prompt('退款原因 / 退款流水号（可选）', '');
      if (remark) payload = { ...payload, remark };
    }
    setBusy(`order:${order.id}`);
    try {
      const response = await fetch(`/api/admin/orders/${order.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = (await response.json()) as { error?: { message?: string } };
      if (!response.ok) {
        toast.error(result.error?.message || '订单操作失败');
        return;
      }
      toast.success(action === 'confirm' ? '已确认收款，套餐已生效' : action === 'cancel' ? '订单已取消' : '订单已标记退款');
      await load();
    } catch {
      toast.error('操作失败，请稍后重试');
    } finally {
      setBusy(null);
    }
  }

  async function invoiceAction(invoice: InvoiceRow, action: 'issue' | 'reject') {
    let payload: Record<string, unknown> = { action };
    if (action === 'issue') {
      const url = window.prompt('请输入电子发票下载链接（可留空，用户可到计费页查看）', invoice.invoiceUrl || '');
      if (url === null) return;
      const remark = window.prompt('开票备注（可选）', invoice.remark || '');
      payload = { ...payload, invoiceUrl: url.trim() || '', remark: remark || undefined };
      if (!window.confirm(`确认已为「${invoice.title}」开具发票（¥${Number(invoice.amount).toFixed(2)}）并通知客户吗？`)) return;
    } else {
      const remark = window.prompt('请输入驳回原因', invoice.remark || '');
      if (!remark || remark.trim().length < 2) {
        toast.error('请填写驳回原因');
        return;
      }
      payload = { ...payload, remark: remark.trim() };
    }
    setBusy(`invoice:${invoice.id}`);
    try {
      const response = await fetch(`/api/admin/invoices/${invoice.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = (await response.json()) as { error?: { message?: string } };
      if (!response.ok) {
        toast.error(result.error?.message || '发票操作失败');
        return;
      }
      toast.success(action === 'issue' ? '发票已开具并通知客户' : '发票申请已驳回');
      await load();
    } catch {
      toast.error('操作失败，请稍后重试');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-5">
      <AdminHeader
        title="订单与发票"
        description="处理套餐订单收款确认、取消、退款，以及发票开具与驳回。确认收款后团队套餐与订阅周期自动更新，并记录审计日志。"
        actions={
          <Button variant="outline" size="sm" onClick={() => void load()}>
            <RefreshCw /> 刷新
          </Button>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-control border border-line bg-card p-0.5">
            {(
              [
                { key: 'orders', label: `订单（${orders.length}）` },
                { key: 'invoices', label: `发票（${invoices.length}）` },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setTab(item.key);
                  setStatusFilter('');
                }}
                className={tab === item.key ? 'rounded-[6px] bg-brand/20 px-3 py-1.5 text-[12px] text-blue-100' : 'rounded-[6px] px-3 py-1.5 text-[12px] text-muted hover:text-ink'}
              >
                {item.label}
              </button>
            ))}
          </div>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={SELECT_CLASS + ' h-8 text-[12px]'}>
            <option value="">全部状态</option>
            {tab === 'orders'
              ? Object.entries(ORDER_STATUS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))
              : Object.entries(INVOICE_STATUS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
          </select>
        </div>
        <form
          className="flex items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            setAppliedQuery(query.trim());
          }}
        >
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tab === 'orders' ? '订单号 / 团队 / 发票抬头' : '发票号 / 抬头 / 订单号'} className="h-8 w-[240px] text-[12px]" />
          <Button type="submit" variant="secondary" size="sm">
            <Search /> 搜索
          </Button>
        </form>
      </div>

      {error ? <AdminError message={error} onRetry={() => void load()} /> : null}

      <div className="rounded-card border border-line bg-card">
        {loading ? (
          <AdminLoading />
        ) : tab === 'orders' ? (
          orders.length === 0 ? (
            <AdminEmpty>暂无符合条件的订单</AdminEmpty>
          ) : (
            <div className="overflow-x-auto">
              <table className={TABLE_CLASS}>
                <thead className={THEAD_CLASS}>
                  <tr>
                    <th className={TH_CLASS}>订单号 / 时间</th>
                    <th className={TH_CLASS}>团队</th>
                    <th className={TH_CLASS}>套餐 / 周期</th>
                    <th className={TH_CLASS}>金额</th>
                    <th className={TH_CLASS}>状态与凭证</th>
                    <th className={TH_CLASS}>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((order) => (
                    <tr key={order.id} className="border-t border-line align-top">
                      <td className={TD_CLASS}>
                        <div className="font-mono text-[12px] text-ink">{order.orderNo}</div>
                        <div className="mt-0.5 text-[11px] text-muted">{fmt(order.createdAt)}</div>
                        {order.invoices.length > 0 ? (
                          <div className="mt-1 space-y-0.5 text-[11px] text-muted">
                            {order.invoices.map((inv) => (
                              <div key={inv.id}>
                                {inv.invoiceNo}（{INVOICE_STATUS[inv.status] || inv.status}）
                              </div>
                            ))}
                          </div>
                        ) : null}
                      </td>
                      <td className={TD_CLASS}>
                        <div className="text-[12.5px] text-slate-200">{order.team?.name || '-'}</div>
                        <div className="mt-0.5 text-[11px] text-muted">当前套餐 {order.team?.plan || '-'}</div>
                        <div className="mt-0.5 text-[11px] text-muted">{order.team?.owner?.email || '-'}</div>
                      </td>
                      <td className={TD_CLASS}>
                        <div className="text-slate-200">{order.plan?.name || order.planCode}</div>
                        <div className="mt-0.5 text-[11.5px] text-muted">{order.billingCycle === 'YEARLY' ? '按年' : '按月'} · {order.planCode}</div>
                      </td>
                      <td className={TD_CLASS + ' tabular-nums text-ink'}>{order.currency === 'USD' ? '$' : '¥'}{Number(order.amount).toFixed(2)}</td>
                      <td className={TD_CLASS}>
                        <Pill tone={orderTone(order.status)}>{ORDER_STATUS[order.status] || order.status}</Pill>
                        {order.paymentReference ? <div className="mt-1 break-all text-[11.5px] text-muted">流水号：{order.paymentReference}</div> : null}
                        {order.paidAt ? <div className="mt-0.5 text-[11px] text-muted">确认于 {fmt(order.paidAt)}</div> : null}
                        {order.remark ? <div className="mt-1 max-w-[180px] break-words text-[11px] text-muted">{order.remark}</div> : null}
                        {order.invoiceTitle ? (
                          <div className="mt-1 text-[11px] text-muted">开票：{order.invoiceTitle}{order.invoiceTaxNo ? ` / ${order.invoiceTaxNo}` : ''}</div>
                        ) : null}
                      </td>
                      <td className={TD_CLASS}>
                        <div className="flex flex-wrap gap-1.5">
                          {order.status === 'PENDING' ? (
                            <>
                              <Button size="sm" disabled={busy !== null} onClick={() => void orderAction(order, 'confirm')}>
                                {busy === `order:${order.id}` ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} 确认收款
                              </Button>
                              <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => void orderAction(order, 'cancel')}>
                                <XCircle /> 取消
                              </Button>
                            </>
                          ) : null}
                          {order.status === 'PAID' ? (
                            <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => void orderAction(order, 'refund')}>
                              标记退款
                            </Button>
                          ) : null}
                          {!['PENDING', 'PAID'].includes(order.status) ? <span className="text-[11.5px] text-muted">—</span> : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : invoices.length === 0 ? (
          <AdminEmpty>暂无符合条件的发票申请</AdminEmpty>
        ) : (
          <div className="overflow-x-auto">
            <table className={TABLE_CLASS}>
              <thead className={THEAD_CLASS}>
                <tr>
                  <th className={TH_CLASS}>发票编号 / 时间</th>
                  <th className={TH_CLASS}>关联订单 / 团队</th>
                  <th className={TH_CLASS}>抬头与税号</th>
                  <th className={TH_CLASS}>金额</th>
                  <th className={TH_CLASS}>状态</th>
                  <th className={TH_CLASS}>接收邮箱</th>
                  <th className={TH_CLASS}>操作</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((invoice) => (
                  <tr key={invoice.id} className="border-t border-line align-top">
                    <td className={TD_CLASS}>
                      <div className="font-mono text-[12px] text-ink">{invoice.invoiceNo}</div>
                      <div className="mt-0.5 text-[11px] text-muted">{fmt(invoice.createdAt)}</div>
                      {invoice.issuedAt ? <div className="mt-0.5 text-[11px] text-muted">开具于 {fmt(invoice.issuedAt)}</div> : null}
                    </td>
                    <td className={TD_CLASS}>
                      <div className="font-mono text-[11.5px] text-slate-300">{invoice.order?.orderNo || '-'}</div>
                      <div className="mt-0.5 text-[11.5px] text-muted">{invoice.order?.team?.name || '-'}</div>
                    </td>
                    <td className={TD_CLASS}>
                      <div className="text-[12.5px] text-slate-200">{invoice.title}</div>
                      <div className="mt-0.5 text-[11px] text-muted">{invoice.taxNo || '未提供税号'}</div>
                    </td>
                    <td className={TD_CLASS + ' tabular-nums text-ink'}>¥{Number(invoice.amount).toFixed(2)}</td>
                    <td className={TD_CLASS}>
                      <Pill tone={invoiceTone(invoice.status)}>{INVOICE_STATUS[invoice.status] || invoice.status}</Pill>
                      {invoice.remark ? <div className="mt-1 max-w-[160px] break-words text-[11px] text-muted">{invoice.remark}</div> : null}
                      {invoice.invoiceUrl ? (
                        <a href={invoice.invoiceUrl} target="_blank" rel="noopener noreferrer" className="mt-1 block max-w-[160px] truncate text-[11px] text-blue-300 underline">
                          {invoice.invoiceUrl}
                        </a>
                      ) : null}
                    </td>
                    <td className={TD_CLASS + ' text-muted'}>{invoice.email || '-'}</td>
                    <td className={TD_CLASS}>
                      <div className="flex flex-wrap gap-1.5">
                        {invoice.status === 'REQUESTED' ? (
                          <>
                            <Button size="sm" disabled={busy !== null} onClick={() => void invoiceAction(invoice, 'issue')}>
                              {busy === `invoice:${invoice.id}` ? <Loader2 className="animate-spin" /> : <Receipt />} 开具发票
                            </Button>
                            <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => void invoiceAction(invoice, 'reject')}>
                              驳回
                            </Button>
                          </>
                        ) : (
                          <span className="text-[11.5px] text-muted">—</span>
                        )}
                      </div>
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
