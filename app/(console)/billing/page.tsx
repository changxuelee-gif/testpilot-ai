'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { CheckCircle2, CreditCard, Loader2, Receipt, RefreshCw, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { QUOTA_LABELS, formatLimit, type PlanLimits } from '@/lib/billing/defaults';

const ORDER_STATUS_LABELS: Record<string, string> = {
  PENDING: '待支付 / 待确认',
  PAID: '已支付',
  CANCELED: '已取消',
  REFUNDED: '已退款',
};

const INVOICE_STATUS_LABELS: Record<string, string> = {
  REQUESTED: '申请中',
  ISSUED: '已开具',
  REJECTED: '已驳回',
};

const SUB_STATUS_LABELS: Record<string, string> = {
  ACTIVE: '生效中',
  TRIALING: '试用中',
  PAST_DUE: '已逾期',
  CANCELED: '已取消',
  EXPIRED: '已过期',
};

interface PlanItem {
  code: string;
  name: string;
  description: string;
  priceMonthly: number;
  priceYearly: number;
  currency: string;
  trialDays: number;
  highlight: boolean;
  features: string[];
  limits: PlanLimits;
}

interface InvoiceItem {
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
}

interface OrderItem {
  id: string;
  orderNo: string;
  planCode: string;
  billingCycle: string;
  amount: number;
  currency: string;
  status: string;
  paymentMethod: string | null;
  paymentReference: string | null;
  paidAt: string | null;
  invoiceTitle: string | null;
  invoiceTaxNo: string | null;
  invoiceEmail: string | null;
  remark: string | null;
  createdAt: string;
  plan?: { code: string; name: string };
  invoices?: InvoiceItem[];
}

interface Overview {
  team: { id: string; name: string; plan: string };
  usage: {
    planCode: string;
    planName: string;
    limits: PlanLimits;
    projects: number;
    members: number;
    apps: number;
    cases: number;
    tasksPerMonth: number;
    aiPerMonth: number;
    apiRunsPerDay: number;
    periodEnd?: string | null;
  };
  subscription: {
    id: string;
    planCode: string;
    status: string;
    billingCycle: string;
    currentPeriodStart: string | null;
    currentPeriodEnd: string | null;
    trialEndsAt: string | null;
    cancelAtPeriodEnd: boolean;
  } | null;
  plans: PlanItem[];
  payment: {
    currency: string;
    onlinePaymentEnabled: boolean;
    paymentProvider: string;
    paymentInstructions: string;
    bankAccountName: string;
    bankName: string;
    bankAccountNo: string;
    invoiceEmail: string;
    invoiceNote: string;
    gracePeriodDays: number;
    trialDays: number;
  };
  orders: OrderItem[];
  invoices: InvoiceItem[];
  canManage: boolean;
}

function money(value: number, currency = 'CNY') {
  return `${currency === 'USD' ? '$' : '¥'}${Number(value).toFixed(2)}`;
}

function dateText(value?: string | null) {
  if (!value) return '-';
  return new Date(value).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false });
}

function UsageBar({ label, used, limit }: { label: string; used: number; limit: number }) {
  const unlimited = limit < 0;
  const percent = unlimited || limit === 0 ? 0 : Math.min(100, Math.round((used / limit) * 100));
  const danger = !unlimited && limit > 0 && used >= limit;
  return (
    <div>
      <div className="flex items-center justify-between text-[12px]">
        <span className="text-slate-300">{label}</span>
        <span className={cn('tabular-nums', danger ? 'text-red-300' : 'text-muted')}>
          {used} / {formatLimit(limit)}
        </span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-sidebar">
        <div
          className={cn('h-full rounded-full transition-all', danger ? 'bg-danger' : percent >= 80 ? 'bg-amber-400' : 'bg-brand-cyan')}
          style={{ width: unlimited ? '100%' : `${percent}%` }}
        />
      </div>
    </div>
  );
}

export default function BillingPage() {
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [cycle, setCycle] = useState<'MONTHLY' | 'YEARLY'>('MONTHLY');
  const [busy, setBusy] = useState<string | null>(null);
  const [invoiceTitle, setInvoiceTitle] = useState('');
  const [invoiceTaxNo, setInvoiceTaxNo] = useState('');
  const [invoiceEmail, setInvoiceEmail] = useState('');
  const [payRefs, setPayRefs] = useState<Record<string, string>>({});
  const [invoiceForm, setInvoiceForm] = useState<Record<string, { title: string; taxNo: string; email: string }>>({});
  const [invoiceOpen, setInvoiceOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/billing/overview', { cache: 'no-store' });
      const payload = (await response.json()) as { data?: Overview; error?: { message?: string } };
      if (!response.ok) {
        toast.error(payload.error?.message || '加载计费信息失败');
        return;
      }
      setData(payload.data || null);
    } catch {
      toast.error('加载计费信息失败，请检查网络');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const currentPlanCode = data?.usage.planCode || data?.team.plan || 'FREE';
  const sortedPlans = useMemo(() => {
    const list = [...(data?.plans || [])];
    return list.sort((a, b) => (a.priceMonthly + a.priceYearly) - (b.priceMonthly + b.priceYearly));
  }, [data?.plans]);

  async function createOrder(plan: PlanItem) {
    if (!data?.canManage) {
      toast.error('仅团队所有者或管理员可操作计费');
      return;
    }
    setBusy(`plan:${plan.code}`);
    try {
      const response = await fetch('/api/billing/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planCode: plan.code,
          billingCycle: cycle,
          invoiceTitle: invoiceTitle.trim() || undefined,
          invoiceTaxNo: invoiceTaxNo.trim() || undefined,
          invoiceEmail: invoiceEmail.trim() || undefined,
        }),
      });
      const payload = (await response.json()) as { data?: { freeSwitch?: boolean; order?: OrderItem }; error?: { message?: string } };
      if (!response.ok) {
        toast.error(payload.error?.message || '创建订单失败');
        return;
      }
      if (payload.data?.freeSwitch) {
        toast.success('已切换为免费版套餐，新配额立即生效');
      } else {
        toast.success(`订单 ${payload.data?.order?.orderNo || ''} 已创建，请按下方转账信息完成支付`);
      }
      await load();
    } catch {
      toast.error('创建订单失败，请稍后重试');
    } finally {
      setBusy(null);
    }
  }

  async function submitPaymentReference(order: OrderItem) {
    const reference = (payRefs[order.id] || '').trim();
    if (!reference) {
      toast.error('请填写银行转账流水号或支付凭证编号');
      return;
    }
    setBusy(`ref:${order.id}`);
    try {
      const response = await fetch(`/api/billing/orders/${order.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paymentReference: reference }),
      });
      const payload = (await response.json()) as { error?: { message?: string } };
      if (!response.ok) {
        toast.error(payload.error?.message || '提交支付凭证失败');
        return;
      }
      toast.success('支付凭证已提交，管理员确认收款后套餐自动生效');
      setPayRefs((prev) => ({ ...prev, [order.id]: '' }));
      await load();
    } catch {
      toast.error('提交失败，请稍后重试');
    } finally {
      setBusy(null);
    }
  }

  async function requestInvoice(order: OrderItem) {
    const form = invoiceForm[order.id] || {
      title: order.invoiceTitle || invoiceTitle || '',
      taxNo: order.invoiceTaxNo || invoiceTaxNo || '',
      email: order.invoiceEmail || invoiceEmail || '',
    };
    if (form.title.trim().length < 2) {
      toast.error('请填写至少 2 个字符的发票抬头');
      return;
    }
    setBusy(`invoice:${order.id}`);
    try {
      const response = await fetch(`/api/billing/orders/${order.id}/invoice`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: form.title.trim(),
          taxNo: form.taxNo.trim() || undefined,
          email: form.email.trim() || undefined,
        }),
      });
      const payload = (await response.json()) as { error?: { message?: string } };
      if (!response.ok) {
        toast.error(payload.error?.message || '申请发票失败');
        return;
      }
      toast.success('发票申请已提交，平台将尽快开具');
      setInvoiceOpen(null);
      await load();
    } catch {
      toast.error('申请发票失败，请稍后重试');
    } finally {
      setBusy(null);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-48 animate-pulse rounded bg-hover" />
        <div className="grid gap-4 lg:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <div key={item} className="h-40 animate-pulse rounded-card bg-hover/60" />
          ))}
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-card border border-line bg-card p-6 text-[13px] text-muted">
        暂时无法加载计费信息。
        <Button variant="secondary" size="sm" className="ml-3" onClick={() => void load()}>
          <RefreshCw /> 重试
        </Button>
      </div>
    );
  }

  const { usage, payment, subscription } = data;
  const isManage = data.canManage;
  const yearlySavings = (plan: PlanItem) => {
    const monthlyTotal = plan.priceMonthly * 12;
    if (!plan.priceYearly || !monthlyTotal || plan.priceYearly >= monthlyTotal) return null;
    return Math.round((1 - plan.priceYearly / monthlyTotal) * 100);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold text-ink">计费与订阅</h1>
          <p className="mt-1 text-[12.5px] text-muted">管理团队套餐、配额用量、订单支付与发票申请。</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()}>
          <RefreshCw /> 刷新
        </Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <div className="rounded-card border border-line bg-card p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="text-[11.5px] uppercase tracking-[0.08em] text-slate-500">当前套餐</div>
              <div className="mt-1 flex items-center gap-2">
                <span className="text-[22px] font-semibold text-ink">{usage.planName || currentPlanCode}</span>
                <span className="rounded-full border border-brand/40 bg-brand/10 px-2 py-0.5 text-[11px] text-blue-200">{currentPlanCode}</span>
              </div>
              <div className="mt-1 text-[12.5px] text-muted">
                {subscription ? (
                  <>
                    状态：{SUB_STATUS_LABELS[subscription.status] || subscription.status} · 计费周期：
                    {subscription.billingCycle === 'YEARLY' ? '按年' : '按月'}
                    {subscription.currentPeriodEnd ? ` · 当前周期至 ${dateText(subscription.currentPeriodEnd)}` : ''}
                    {subscription.trialEndsAt ? ` · 试用期至 ${dateText(subscription.trialEndsAt)}` : ''}
                  </>
                ) : (
                  '尚未创建订阅记录，当前配额按团队套餐与免费版回退策略计算'
                )}
              </div>
            </div>
            <Link href="/pricing" className="text-[12.5px] text-blue-300 hover:text-cyan-300">
              查看套餐详情 →
            </Link>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <UsageBar label={QUOTA_LABELS.projects} used={usage.projects} limit={usage.limits.projects} />
            <UsageBar label={QUOTA_LABELS.members} used={usage.members} limit={usage.limits.members} />
            <UsageBar label={QUOTA_LABELS.apps} used={usage.apps} limit={usage.limits.apps} />
            <UsageBar label={QUOTA_LABELS.cases} used={usage.cases} limit={usage.limits.cases} />
            <UsageBar label={QUOTA_LABELS.tasksPerMonth} used={usage.tasksPerMonth} limit={usage.limits.tasksPerMonth} />
            <UsageBar label={QUOTA_LABELS.aiPerMonth} used={usage.aiPerMonth} limit={usage.limits.aiPerMonth} />
            <div className="sm:col-span-2">
              <UsageBar label={`${QUOTA_LABELS.apiRunsPerDay}（今日估算）`} used={usage.apiRunsPerDay} limit={usage.limits.apiRunsPerDay} />
            </div>
          </div>
          <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
            配额说明：项目 / 成员 / 应用 / 用例按团队累计数量计算；任务、AI 用例、API 执行按自然月/自然日统计；超限时对应操作将被拦截并提示升级套餐。订阅到期后超过宽限期（{payment.gracePeriodDays} 天）将自动回退为免费版配额。
          </p>
        </div>

        <div className="rounded-card border border-line bg-card p-5">
          <div className="flex items-center gap-2 text-[14px] font-medium text-ink">
            <Wallet className="h-4 w-4 text-cyan-300" /> 支付与开票信息
          </div>
          {payment.onlinePaymentEnabled ? (
            <p className="mt-2 text-[12.5px] leading-relaxed text-emerald-200">
              当前已启用在线支付通道（{payment.paymentProvider}），可在创建订单后按支付指引完成在线付款。
            </p>
          ) : (
            <p className="mt-2 rounded-control border border-amber-500/25 bg-amber-500/5 px-3 py-2 text-[12px] leading-relaxed text-amber-200">
              在线支付通道暂未开通：当前采用「创建订单 → 对公转账 → 平台管理员确认收款 → 自动开通」流程。管理员确认后订阅立即生效并发送邮件通知。
            </p>
          )}
          <div className="mt-3 space-y-1.5 text-[12.5px] text-slate-300">
            <div>
              <span className="text-muted">收款户名：</span>
              {payment.bankAccountName || '请联系客服获取'}
            </div>
            <div>
              <span className="text-muted">开户银行：</span>
              {payment.bankName || '请联系客服获取'}
            </div>
            <div>
              <span className="text-muted">银行账号：</span>
              <span className="font-mono">{payment.bankAccountNo || '请联系客服获取'}</span>
            </div>
            {payment.invoiceEmail ? (
              <div>
                <span className="text-muted">发票邮箱：</span>
                {payment.invoiceEmail}
              </div>
            ) : null}
          </div>
          {payment.paymentInstructions ? (
            <p className="mt-3 whitespace-pre-line rounded-control border border-line bg-sidebar/40 p-3 text-[12px] leading-relaxed text-muted">
              {payment.paymentInstructions}
            </p>
          ) : null}
          {payment.invoiceNote ? <p className="mt-2 text-[11.5px] leading-relaxed text-muted">开票说明：{payment.invoiceNote}</p> : null}
          <Link href="/legal/refund" className="mt-3 inline-block text-[12px] text-blue-300 hover:text-cyan-300">
            退款与订阅政策 →
          </Link>
        </div>
      </div>

      <div className="rounded-card border border-line bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-[14px] font-medium text-ink">
              <CreditCard className="h-4 w-4 text-cyan-300" /> 套餐升级与切换
            </div>
            <p className="mt-1 text-[12px] text-muted">
              {isManage ? '选择计费周期后点击套餐按钮创建订单；免费版可立即切换。' : '仅团队所有者（OWNER）或管理员（ADMIN）可创建订单与申请发票。'}
            </p>
          </div>
          <div className="inline-flex rounded-control border border-line bg-sidebar/60 p-0.5">
            {(['MONTHLY', 'YEARLY'] as const).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setCycle(item)}
                className={cn(
                  'rounded-[6px] px-3 py-1.5 text-[12px] transition-colors',
                  cycle === item ? 'bg-brand/20 text-blue-100' : 'text-muted hover:text-ink',
                )}
              >
                {item === 'MONTHLY' ? '按月' : '按年'}
              </button>
            ))}
          </div>
        </div>

        {isManage ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div>
              <Label htmlFor="billing-invoice-title">默认发票抬头（可选）</Label>
              <Input id="billing-invoice-title" value={invoiceTitle} onChange={(e) => setInvoiceTitle(e.target.value)} placeholder="公司名称，创建订单时附带" />
            </div>
            <div>
              <Label htmlFor="billing-invoice-tax">纳税人识别号（可选）</Label>
              <Input id="billing-invoice-tax" value={invoiceTaxNo} onChange={(e) => setInvoiceTaxNo(e.target.value)} placeholder="统一社会信用代码" />
            </div>
            <div>
              <Label htmlFor="billing-invoice-email">发票接收邮箱（可选）</Label>
              <Input id="billing-invoice-email" type="email" value={invoiceEmail} onChange={(e) => setInvoiceEmail(e.target.value)} placeholder="finance@company.com" />
            </div>
          </div>
        ) : null}

        <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {sortedPlans.map((plan) => {
            const isCurrent = plan.code === currentPlanCode;
            const price = cycle === 'YEARLY' ? plan.priceYearly : plan.priceMonthly;
            const isFree = plan.code === 'FREE';
            const isEnterprise = plan.code === 'ENTERPRISE' || (plan.priceMonthly === 0 && plan.priceYearly === 0 && plan.trialDays > 0);
            const saving = yearlySavings(plan);
            return (
              <div
                key={plan.code}
                className={cn(
                  'flex flex-col rounded-card border p-4',
                  plan.highlight ? 'border-brand/50 bg-brand/5' : 'border-line bg-sidebar/30',
                  isCurrent && 'border-emerald-500/40',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[14px] font-medium text-ink">{plan.name}</div>
                  {isCurrent ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-200">
                      <CheckCircle2 className="h-3 w-3" /> 当前
                    </span>
                  ) : null}
                </div>
                {isEnterprise ? (
                  <div className="mt-2 text-[20px] font-semibold text-ink">联系咨询</div>
                ) : (
                  <div className="mt-2 flex items-baseline gap-1">
                    <span className="text-[22px] font-semibold tabular-nums text-ink">{money(price, plan.currency)}</span>
                    <span className="text-[11.5px] text-muted">/{cycle === 'YEARLY' ? '年' : '月'}</span>
                  </div>
                )}
                <div className="mt-1 flex flex-wrap gap-1.5 text-[11px] text-slate-400">
                  {plan.trialDays > 0 && !isFree ? <span className="rounded border border-line px-1.5 py-0.5">含 {plan.trialDays} 天试用</span> : null}
                  {saving && cycle === 'YEARLY' ? <span className="rounded border border-emerald-500/30 px-1.5 py-0.5 text-emerald-200">省 {saving}%</span> : null}
                  <span className="rounded border border-line px-1.5 py-0.5">任务 {formatLimit(plan.limits.tasksPerMonth)}/月</span>
                  <span className="rounded border border-line px-1.5 py-0.5">AI {formatLimit(plan.limits.aiPerMonth)}/月</span>
                </div>
                <p className="mt-2 flex-1 text-[12px] leading-relaxed text-muted">{plan.description}</p>
                {isCurrent && isFree ? (
                  <Button className="mt-3" variant="outline" size="sm" disabled>
                    当前套餐
                  </Button>
                ) : (
                  <Button
                    className="mt-3"
                    variant={plan.highlight ? 'primary' : 'secondary'}
                    size="sm"
                    disabled={!isManage || busy !== null}
                    onClick={() => void createOrder(plan)}
                  >
                    {busy === `plan:${plan.code}` ? <Loader2 className="animate-spin" /> : null}
                    {isFree ? '切换为免费版' : isEnterprise ? '提交企业版申请' : `升级为${plan.name}`}
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="rounded-card border border-line bg-card">
        <div className="flex items-center gap-2 border-b border-line px-5 py-3.5 text-[14px] font-medium text-ink">
          <Receipt className="h-4 w-4 text-cyan-300" /> 订单记录
        </div>
        {data.orders.length === 0 ? (
          <div className="p-5 text-[13px] text-muted">暂无订单记录。</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-[12.5px]">
              <thead className="bg-sidebar/40 text-[11.5px] text-muted">
                <tr>
                  <th className="px-4 py-2.5 font-medium">订单号</th>
                  <th className="px-4 py-2.5 font-medium">套餐 / 周期</th>
                  <th className="px-4 py-2.5 font-medium">金额</th>
                  <th className="px-4 py-2.5 font-medium">状态</th>
                  <th className="px-4 py-2.5 font-medium">支付凭证 / 发票</th>
                  <th className="px-4 py-2.5 font-medium">操作</th>
                </tr>
              </thead>
              <tbody>
                {data.orders.map((order) => {
                  const activeInvoice = order.invoices?.find((invoice) => ['REQUESTED', 'ISSUED'].includes(invoice.status));
                  return (
                    <tr key={order.id} className="border-t border-line align-top">
                      <td className="px-4 py-3">
                        <div className="font-mono text-[12px] text-ink">{order.orderNo}</div>
                        <div className="mt-0.5 text-[11px] text-muted">{dateText(order.createdAt)}</div>
                      </td>
                      <td className="px-4 py-3">
                        {order.plan?.name || order.planCode} · {order.billingCycle === 'YEARLY' ? '按年' : '按月'}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-ink">{money(order.amount, order.currency)}</td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            'rounded-full border px-2 py-0.5 text-[11px]',
                            order.status === 'PAID'
                              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                              : order.status === 'PENDING'
                                ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                                : 'border-line bg-sidebar/60 text-muted',
                          )}
                        >
                          {ORDER_STATUS_LABELS[order.status] || order.status}
                        </span>
                        {order.paidAt ? <div className="mt-1 text-[11px] text-muted">确认于 {dateText(order.paidAt)}</div> : null}
                      </td>
                      <td className="px-4 py-3">
                        {order.paymentReference ? <div className="text-[12px] text-slate-300">流水号：{order.paymentReference}</div> : null}
                        {order.invoices && order.invoices.length > 0 ? (
                          <div className="mt-1 space-y-0.5 text-[11.5px] text-muted">
                            {order.invoices.map((invoice) => (
                              <div key={invoice.id}>
                                {invoice.invoiceNo}（{INVOICE_STATUS_LABELS[invoice.status] || invoice.status}）
                                {invoice.invoiceUrl ? (
                                  <a href={invoice.invoiceUrl} target="_blank" rel="noopener noreferrer" className="ml-1 text-blue-300 underline">
                                    下载
                                  </a>
                                ) : null}
                              </div>
                            ))}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        {isManage && order.status === 'PENDING' ? (
                          <div className="space-y-2">
                            <Input
                              value={payRefs[order.id] || ''}
                              onChange={(e) => setPayRefs((prev) => ({ ...prev, [order.id]: e.target.value }))}
                              placeholder="填写转账流水号 / 凭证号"
                              className="h-8 text-[12px]"
                            />
                            <Button size="sm" variant="secondary" disabled={busy !== null} onClick={() => void submitPaymentReference(order)}>
                              {busy === `ref:${order.id}` ? <Loader2 className="animate-spin" /> : null} 提交支付凭证
                            </Button>
                          </div>
                        ) : null}
                        {isManage && order.status === 'PAID' && !activeInvoice ? (
                          invoiceOpen === order.id ? (
                            <div className="space-y-2">
                              <Input
                                value={
                                  (invoiceForm[order.id] || {
                                    title: order.invoiceTitle || invoiceTitle || '',
                                    taxNo: order.invoiceTaxNo || invoiceTaxNo || '',
                                    email: order.invoiceEmail || invoiceEmail || '',
                                  }).title
                                }
                                onChange={(e) =>
                                  setInvoiceForm((prev) => ({
                                    ...prev,
                                    [order.id]: {
                                      title: e.target.value,
                                      taxNo: prev[order.id]?.taxNo ?? (order.invoiceTaxNo || invoiceTaxNo || ''),
                                      email: prev[order.id]?.email ?? (order.invoiceEmail || invoiceEmail || ''),
                                    },
                                  }))
                                }
                                placeholder="发票抬头"
                                className="h-8 text-[12px]"
                              />
                              <div className="grid grid-cols-2 gap-2">
                                <Input
                                  value={invoiceForm[order.id]?.taxNo ?? (order.invoiceTaxNo || invoiceTaxNo || '')}
                                  onChange={(e) =>
                                    setInvoiceForm((prev) => ({
                                      ...prev,
                                      [order.id]: {
                                        title: prev[order.id]?.title ?? (order.invoiceTitle || invoiceTitle || ''),
                                        taxNo: e.target.value,
                                        email: prev[order.id]?.email ?? (order.invoiceEmail || invoiceEmail || ''),
                                      },
                                    }))
                                  }
                                  placeholder="税号（可选）"
                                  className="h-8 text-[12px]"
                                />
                                <Input
                                  type="email"
                                  value={invoiceForm[order.id]?.email ?? (order.invoiceEmail || invoiceEmail || '')}
                                  onChange={(e) =>
                                    setInvoiceForm((prev) => ({
                                      ...prev,
                                      [order.id]: {
                                        title: prev[order.id]?.title ?? (order.invoiceTitle || invoiceTitle || ''),
                                        taxNo: prev[order.id]?.taxNo ?? (order.invoiceTaxNo || invoiceTaxNo || ''),
                                        email: e.target.value,
                                      },
                                    }))
                                  }
                                  placeholder="接收邮箱"
                                  className="h-8 text-[12px]"
                                />
                              </div>
                              <div className="flex gap-2">
                                <Button size="sm" disabled={busy !== null} onClick={() => void requestInvoice(order)}>
                                  {busy === `invoice:${order.id}` ? <Loader2 className="animate-spin" /> : null} 提交申请
                                </Button>
                                <Button size="sm" variant="ghost" onClick={() => setInvoiceOpen(null)}>
                                  取消
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setInvoiceOpen(order.id);
                                setInvoiceForm((prev) => ({
                                  ...prev,
                                  [order.id]: {
                                    title: order.invoiceTitle || invoiceTitle || '',
                                    taxNo: order.invoiceTaxNo || invoiceTaxNo || '',
                                    email: order.invoiceEmail || invoiceEmail || '',
                                  },
                                }));
                              }}
                            >
                              申请发票
                            </Button>
                          )
                        ) : null}
                        {order.status !== 'PENDING' && order.status !== 'PAID' ? <span className="text-[11.5px] text-muted">—</span> : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {data.invoices.length > 0 ? (
        <div className="rounded-card border border-line bg-card">
          <div className="border-b border-line px-5 py-3.5 text-[14px] font-medium text-ink">发票记录</div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-[12.5px]">
              <thead className="bg-sidebar/40 text-[11.5px] text-muted">
                <tr>
                  <th className="px-4 py-2.5 font-medium">发票编号</th>
                  <th className="px-4 py-2.5 font-medium">抬头 / 税号</th>
                  <th className="px-4 py-2.5 font-medium">金额</th>
                  <th className="px-4 py-2.5 font-medium">状态</th>
                  <th className="px-4 py-2.5 font-medium">接收邮箱</th>
                  <th className="px-4 py-2.5 font-medium">开具时间</th>
                </tr>
              </thead>
              <tbody>
                {data.invoices.map((invoice) => (
                  <tr key={invoice.id} className="border-t border-line">
                    <td className="px-4 py-3 font-mono text-[12px] text-ink">{invoice.invoiceNo}</td>
                    <td className="px-4 py-3">
                      <div className="text-slate-300">{invoice.title}</div>
                      {invoice.taxNo ? <div className="mt-0.5 text-[11px] text-muted">{invoice.taxNo}</div> : null}
                    </td>
                    <td className="px-4 py-3 tabular-nums">{money(invoice.amount)}</td>
                    <td className="px-4 py-3">{INVOICE_STATUS_LABELS[invoice.status] || invoice.status}</td>
                    <td className="px-4 py-3 text-muted">{invoice.email || '-'}</td>
                    <td className="px-4 py-3 text-muted">{invoice.issuedAt ? dateText(invoice.issuedAt) : '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}
