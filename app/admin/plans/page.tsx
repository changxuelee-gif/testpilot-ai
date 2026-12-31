'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Loader2, Package, Pencil, Plus, RefreshCw, Star, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { AdminEmpty, AdminError, AdminHeader, AdminLoading, Pill, SELECT_CLASS, TABLE_CLASS, TD_CLASS, TH_CLASS, THEAD_CLASS, TEXTAREA_CLASS } from '@/components/domain/admin-ui';
import { QUOTA_LABELS, formatLimit, type PlanLimits } from '@/lib/billing/defaults';

interface PlanRow {
  id: string;
  code: string;
  name: string;
  description: string;
  priceMonthly: number;
  priceYearly: number;
  currency: string;
  trialDays: number;
  isPublic: boolean;
  isActive: boolean;
  highlight: boolean;
  sortOrder: number;
  features: string[];
  limits: Partial<PlanLimits>;
  createdAt: string;
}

const LIMIT_KEYS: Array<keyof PlanLimits> = ['projects', 'members', 'apps', 'cases', 'tasksPerMonth', 'aiPerMonth', 'apiRunsPerDay'];

const EMPTY_FORM = {
  code: '',
  name: '',
  description: '',
  priceMonthly: '0',
  priceYearly: '0',
  currency: 'CNY',
  trialDays: '0',
  sortOrder: '0',
  isPublic: true,
  isActive: true,
  highlight: false,
  features: '',
  limits: {} as Record<string, string>,
};

export default function AdminPlansPage() {
  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/admin/plans', { cache: 'no-store' });
      const payload = (await response.json()) as { data?: PlanRow[]; error?: { message?: string } };
      if (!response.ok) {
        setError(payload.error?.message || '加载套餐失败');
        return;
      }
      setPlans(payload.data || []);
    } catch {
      setError('加载套餐失败，请检查网络');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function openCreate() {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      limits: Object.fromEntries(LIMIT_KEYS.map((key) => [key, '0'])),
    });
    setFormOpen(true);
  }

  function openEdit(plan: PlanRow) {
    setEditingId(plan.id);
    setForm({
      code: plan.code,
      name: plan.name,
      description: plan.description,
      priceMonthly: String(plan.priceMonthly),
      priceYearly: String(plan.priceYearly),
      currency: plan.currency,
      trialDays: String(plan.trialDays),
      sortOrder: String(plan.sortOrder),
      isPublic: plan.isPublic,
      isActive: plan.isActive,
      highlight: plan.highlight,
      features: (plan.features || []).join('\n'),
      limits: Object.fromEntries(LIMIT_KEYS.map((key) => [key, String(plan.limits?.[key] ?? 0)])),
    });
    setFormOpen(true);
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (form.name.trim().length < 2) return toast.error('套餐名称至少 2 个字符');
    if (!editingId) {
      if (form.code.trim().length < 2) return toast.error('请填写套餐编码');
      if (!/^[A-Z][A-Z0-9_]{1,19}$/.test(form.code.trim().toUpperCase())) return toast.error('套餐编码需为 2-20 位大写字母、数字或下划线，且以字母开头');
    }
    const limits = Object.fromEntries(LIMIT_KEYS.map((key) => [key, Number(form.limits[key] || 0)]));
    if (LIMIT_KEYS.some((key) => !Number.isInteger(limits[key]) || limits[key] < -1)) return toast.error('配额必须为整数，-1 表示不限');
    setSaving(true);
    try {
      const body = {
        ...(editingId ? {} : { code: form.code.trim().toUpperCase() }),
        name: form.name.trim(),
        description: form.description.trim(),
        priceMonthly: Number(form.priceMonthly || 0),
        priceYearly: Number(form.priceYearly || 0),
        currency: form.currency.trim().toUpperCase() || 'CNY',
        trialDays: Number(form.trialDays || 0),
        sortOrder: Number(form.sortOrder || 0),
        isPublic: form.isPublic,
        isActive: form.isActive,
        highlight: form.highlight,
        features: form.features
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean),
        limits,
      };
      const response = await fetch(editingId ? `/api/admin/plans/${editingId}` : '/api/admin/plans', {
        method: editingId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const payload = (await response.json()) as { error?: { message?: string; details?: Array<{ message: string }> } };
      if (!response.ok) {
        toast.error(payload.error?.details?.[0]?.message || payload.error?.message || '保存套餐失败');
        return;
      }
      toast.success(editingId ? '套餐已更新' : '套餐已创建');
      setFormOpen(false);
      await load();
    } catch {
      toast.error('保存失败，请稍后重试');
    } finally {
      setSaving(false);
    }
  }

  async function removePlan(plan: PlanRow) {
    if (!window.confirm(`确定删除套餐「${plan.name}」吗？已被团队订阅或存在订单的套餐无法删除，只能停用。`)) return;
    setBusy(plan.id);
    try {
      const response = await fetch(`/api/admin/plans/${plan.id}`, { method: 'DELETE' });
      const payload = (await response.json()) as { error?: { message?: string } };
      if (!response.ok) {
        toast.error(payload.error?.message || '删除套餐失败');
        return;
      }
      toast.success('套餐已删除');
      await load();
    } catch {
      toast.error('删除失败，请稍后重试');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-5">
      <AdminHeader
        title="计费套餐"
        description="配置平台对外售卖的套餐、价格、试用天数、功能描述与 7 项资源配额。修改后 /pricing 页面与用户计费页实时生效。"
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void load()}>
              <RefreshCw /> 刷新
            </Button>
            <Button size="sm" onClick={openCreate}>
              <Plus /> 新增套餐
            </Button>
          </>
        }
      />

      {formOpen ? (
        <form onSubmit={save} className="rounded-card border border-brand/40 bg-card p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-[14px] font-medium text-ink">
              <Package className="h-4 w-4 text-cyan-300" /> {editingId ? `编辑套餐：${form.name || form.code}` : '新增套餐'}
            </div>
            <Button type="button" variant="ghost" size="sm" onClick={() => setFormOpen(false)}>
              收起
            </Button>
          </div>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <div>
              <Label htmlFor="plan-code">套餐编码（创建后不可修改）</Label>
              <Input id="plan-code" value={form.code} disabled={Boolean(editingId)} onChange={(e) => setForm((prev) => ({ ...prev, code: e.target.value.toUpperCase() }))} placeholder="例如 GROWTH" />
            </div>
            <div>
              <Label htmlFor="plan-name">套餐名称</Label>
              <Input id="plan-name" value={form.name} onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))} placeholder="例如 成长版" />
            </div>
            <div>
              <Label htmlFor="plan-currency">币种</Label>
              <select id="plan-currency" value={form.currency} onChange={(e) => setForm((prev) => ({ ...prev, currency: e.target.value }))} className={SELECT_CLASS + ' w-full'}>
                <option value="CNY">CNY（人民币）</option>
                <option value="USD">USD（美元）</option>
              </select>
            </div>
            <div>
              <Label htmlFor="plan-monthly">月付价格</Label>
              <Input id="plan-monthly" type="number" min={0} step="0.01" value={form.priceMonthly} onChange={(e) => setForm((prev) => ({ ...prev, priceMonthly: e.target.value }))} />
            </div>
            <div>
              <Label htmlFor="plan-yearly">年付价格</Label>
              <Input id="plan-yearly" type="number" min={0} step="0.01" value={form.priceYearly} onChange={(e) => setForm((prev) => ({ ...prev, priceYearly: e.target.value }))} />
            </div>
            <div>
              <Label htmlFor="plan-trial">试用天数</Label>
              <Input id="plan-trial" type="number" min={0} max={365} value={form.trialDays} onChange={(e) => setForm((prev) => ({ ...prev, trialDays: e.target.value }))} />
            </div>
            <div>
              <Label htmlFor="plan-sort">排序值（越小越靠前）</Label>
              <Input id="plan-sort" type="number" min={0} value={form.sortOrder} onChange={(e) => setForm((prev) => ({ ...prev, sortOrder: e.target.value }))} />
            </div>
            <div className="md:col-span-2">
              <Label htmlFor="plan-desc">套餐简介</Label>
              <Input id="plan-desc" value={form.description} onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))} placeholder="面向 10-50 人质量团队的完整方案" />
            </div>
            <div className="md:col-span-3 grid gap-2 sm:grid-cols-3">
              {(
                [
                  { key: 'isActive', label: '启用（可被订阅）' },
                  { key: 'isPublic', label: '公开展示在定价页' },
                  { key: 'highlight', label: '推荐套餐（高亮）' },
                ] as const
              ).map((item) => (
                <label key={item.key} className="flex items-center gap-2 rounded-control border border-line bg-sidebar/30 px-3 py-2 text-[12.5px] text-slate-300">
                  <input
                    type="checkbox"
                    checked={Boolean(form[item.key])}
                    onChange={(e) => setForm((prev) => ({ ...prev, [item.key]: e.target.checked }))}
                    className="h-4 w-4 rounded border-line bg-card"
                  />
                  {item.label}
                </label>
              ))}
            </div>
            <div className="md:col-span-3">
              <Label>资源配额（-1 表示不限）</Label>
              <div className="mt-1.5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {LIMIT_KEYS.map((key) => (
                  <div key={key}>
                    <div className="mb-1 text-[11.5px] text-muted">{QUOTA_LABELS[key]}</div>
                    <Input
                      type="number"
                      min={-1}
                      value={form.limits[key] ?? '0'}
                      onChange={(e) => setForm((prev) => ({ ...prev, limits: { ...prev.limits, [key]: e.target.value } }))}
                      className="h-8 text-[12px]"
                    />
                  </div>
                ))}
              </div>
            </div>
            <div className="md:col-span-3">
              <Label htmlFor="plan-features">功能列表（每行一条）</Label>
              <textarea id="plan-features" rows={5} value={form.features} onChange={(e) => setForm((prev) => ({ ...prev, features: e.target.value }))} className={TEXTAREA_CLASS + ' mt-1.5'} placeholder={'不限项目数\n5 个测试应用\n每月 300 次测试任务'} />
            </div>
          </div>
          <div className="mt-4 flex gap-2">
            <Button type="submit" disabled={saving}>
              {saving ? <Loader2 className="animate-spin" /> : null} {saving ? '保存中…' : editingId ? '保存修改' : '创建套餐'}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setFormOpen(false)}>
              取消
            </Button>
          </div>
        </form>
      ) : null}

      {error ? <AdminError message={error} onRetry={() => void load()} /> : null}

      <div className="rounded-card border border-line bg-card">
        {loading ? (
          <AdminLoading />
        ) : plans.length === 0 ? (
          <AdminEmpty>暂无套餐，点击右上角「新增套餐」创建。</AdminEmpty>
        ) : (
          <div className="overflow-x-auto">
            <table className={TABLE_CLASS}>
              <thead className={THEAD_CLASS}>
                <tr>
                  <th className={TH_CLASS}>排序 / 编码</th>
                  <th className={TH_CLASS}>名称与简介</th>
                  <th className={TH_CLASS}>价格（月 / 年）</th>
                  <th className={TH_CLASS}>试用</th>
                  <th className={TH_CLASS}>配额</th>
                  <th className={TH_CLASS}>状态</th>
                  <th className={TH_CLASS}>操作</th>
                </tr>
              </thead>
              <tbody>
                {plans.map((plan) => (
                  <tr key={plan.id} className="border-t border-line align-top">
                    <td className={TD_CLASS}>
                      <div className="font-mono text-[12px] text-cyan-200">{plan.code}</div>
                      <div className="mt-0.5 text-[11px] text-muted">排序 {plan.sortOrder}</div>
                    </td>
                    <td className={TD_CLASS}>
                      <div className="flex items-center gap-1.5 text-[13px] font-medium text-ink">
                        {plan.name}
                        {plan.highlight ? <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" /> : null}
                      </div>
                      <div className="mt-0.5 max-w-[260px] text-[11.5px] leading-relaxed text-muted">{plan.description || '-'}</div>
                      <div className="mt-1 text-[11px] text-slate-500">功能 {plan.features.length} 条</div>
                    </td>
                    <td className={TD_CLASS}>
                      <div className="tabular-nums text-ink">¥{plan.priceMonthly} / 月</div>
                      <div className="mt-0.5 tabular-nums text-muted">¥{plan.priceYearly} / 年</div>
                    </td>
                    <td className={TD_CLASS}>{plan.trialDays > 0 ? `${plan.trialDays} 天` : '-'}</td>
                    <td className={TD_CLASS}>
                      <div className="grid max-w-[220px] grid-cols-1 gap-0.5 text-[11px] text-muted">
                        <span>任务 {formatLimit(plan.limits?.tasksPerMonth ?? 0)}/月 · AI {formatLimit(plan.limits?.aiPerMonth ?? 0)}/月</span>
                        <span>项目 {formatLimit(plan.limits?.projects ?? 0)} · 成员 {formatLimit(plan.limits?.members ?? 0)}</span>
                        <span>应用 {formatLimit(plan.limits?.apps ?? 0)} · 用例 {formatLimit(plan.limits?.cases ?? 0)}</span>
                        <span>API {formatLimit(plan.limits?.apiRunsPerDay ?? 0)}/日</span>
                      </div>
                    </td>
                    <td className={TD_CLASS}>
                      <div className="flex flex-wrap gap-1">
                        <Pill tone={plan.isActive ? 'green' : 'muted'}>{plan.isActive ? '启用' : '停用'}</Pill>
                        <Pill tone={plan.isPublic ? 'blue' : 'muted'}>{plan.isPublic ? '公开' : '隐藏'}</Pill>
                      </div>
                    </td>
                    <td className={TD_CLASS}>
                      <div className="flex gap-1.5">
                        <Button variant="secondary" size="sm" onClick={() => openEdit(plan)}>
                          <Pencil /> 编辑
                        </Button>
                        <Button variant="ghost" size="sm" disabled={busy === plan.id || plan.code === 'FREE'} onClick={() => void removePlan(plan)} title={plan.code === 'FREE' ? '免费版不可删除' : undefined}>
                          {busy === plan.id ? <Loader2 className="animate-spin" /> : <Trash2 />} 删除
                        </Button>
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
