'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { CheckCircle2, Loader2, Mail, RefreshCw, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AdminError, AdminHeader, AdminLoading, Pill, SELECT_CLASS, TEXTAREA_CLASS } from '@/components/domain/admin-ui';
import { cn } from '@/lib/utils';

type FieldType = 'text' | 'textarea' | 'number' | 'toggle' | 'select' | 'password';

interface FieldDef {
  key: string;
  label: string;
  type: FieldType;
  hint?: string;
  placeholder?: string;
  options?: Array<{ value: string; label: string }>;
  wide?: boolean;
}

interface CategoryDef {
  key: string;
  label: string;
  description: string;
  fields: FieldDef[];
}

const FIELD_CONFIG: CategoryDef[] = [
  {
    key: 'general',
    label: '站点与备案信息',
    description: '站点名称、联系方式、ICP/公安备案与页脚文案，保存后官网、控制台与页脚立即生效。',
    fields: [
      { key: 'siteName', label: '站点名称', type: 'text' },
      { key: 'siteTagline', label: '站点副标语', type: 'text', wide: true },
      { key: 'companyName', label: '运营主体公司名称', type: 'text' },
      { key: 'companyAddress', label: '公司地址', type: 'text', wide: true },
      { key: 'supportEmail', label: '客服邮箱', type: 'text' },
      { key: 'salesEmail', label: '商务邮箱', type: 'text' },
      { key: 'servicePhone', label: '客服电话', type: 'text' },
      { key: 'serviceHours', label: '服务时间', type: 'text' },
      { key: 'icpNumber', label: 'ICP 备案号', type: 'text', hint: '例如：京ICP备XXXXXXXX号-1；请填写真实备案号，留空则不展示' },
      { key: 'policeRecordNumber', label: '公安备案号', type: 'text', hint: '例如：京公网安备 110XXXXXXXXXXXXX 号' },
      { key: 'policeRecordUrl', label: '公安备案链接', type: 'text', wide: true, placeholder: 'https://beian.mps.gov.cn/...' },
      { key: 'footerNote', label: '页脚补充文案', type: 'textarea', wide: true },
      { key: 'announcement', label: '全站公告', type: 'textarea', wide: true, hint: '显示在官网与控制台顶部的横幅，留空不显示' },
      { key: 'maintenanceNotice', label: '维护提示文案', type: 'textarea', wide: true, hint: '开启维护模式时展示给用户' },
    ],
  },
  {
    key: 'billing',
    label: '计费与支付',
    description: '默认套餐、试用期、对公收款信息与发票说明；套餐价格与配额请前往「计费套餐」管理。',
    fields: [
      { key: 'currency', label: '结算币种', type: 'text', placeholder: 'CNY' },
      { key: 'defaultPlanCode', label: '默认套餐编码', type: 'text', hint: '新团队注册后默认分配的套餐 code' },
      { key: 'trialDays', label: '试用天数', type: 'number' },
      { key: 'gracePeriodDays', label: '宽限期天数', type: 'number' },
      { key: 'onlinePaymentEnabled', label: '开启在线支付', type: 'toggle', hint: '当前版本在线支付通道为预留，建议保持关闭并使用人工确认收款' },
      {
        key: 'paymentProvider',
        label: '支付通道',
        type: 'select',
        options: [
          { value: 'manual', label: '线下转账 / 人工确认' },
          { value: 'alipay', label: '支付宝（预留）' },
          { value: 'wechat', label: '微信支付（预留）' },
          { value: 'stripe', label: 'Stripe（预留）' },
        ],
      },
      { key: 'paymentInstructions', label: '支付说明', type: 'textarea', wide: true },
      { key: 'bankAccountName', label: '收款户名', type: 'text' },
      { key: 'bankName', label: '开户银行', type: 'text' },
      { key: 'bankAccountNo', label: '对公账号', type: 'text' },
      { key: 'invoiceEmail', label: '发票接收邮箱', type: 'text' },
      { key: 'invoiceNote', label: '发票说明', type: 'textarea', wide: true },
    ],
  },
  {
    key: 'email',
    label: '邮件服务',
    description: '验证码、找回密码、邀请与通知邮件通道；未开启时仅记录日志并回退开发模式。',
    fields: [
      { key: 'enabled', label: '启用真实邮件外发', type: 'toggle', hint: '关闭时所有邮件仅写入发送日志，不真实投递' },
      {
        key: 'provider',
        label: '发送通道',
        type: 'select',
        options: [
          { value: 'log', label: '仅记录日志（不投递）' },
          { value: 'smtp', label: 'SMTP 邮件服务器' },
          { value: 'resend', label: 'Resend API' },
        ],
      },
      { key: 'fromName', label: '发件人名称', type: 'text' },
      { key: 'fromEmail', label: '发件人邮箱', type: 'text' },
      { key: 'replyTo', label: '回复邮箱', type: 'text' },
      { key: 'smtpHost', label: 'SMTP 主机', type: 'text', placeholder: 'smtp.exmail.qq.com' },
      { key: 'smtpPort', label: 'SMTP 端口', type: 'number', placeholder: '465 / 587' },
      { key: 'smtpSecure', label: '使用 SSL/TLS（465 端口通常开启）', type: 'toggle' },
      { key: 'smtpUser', label: 'SMTP 用户名', type: 'text' },
      { key: 'smtpPass', label: 'SMTP 密码 / 授权码', type: 'password', hint: '加密存储，留空表示保持原密码不变' },
      { key: 'resendApiKey', label: 'Resend API Key', type: 'password', hint: '加密存储，留空表示保持不变' },
    ],
  },
  {
    key: 'analytics',
    label: '统计代码',
    description: 'GA4、百度统计与自定义统计代码；分析类脚本默认需用户同意 Cookie 后加载。',
    fields: [
      { key: 'enabled', label: '启用统计脚本', type: 'toggle' },
      { key: 'consentRequired', label: '需用户 Cookie 同意后加载分析脚本', type: 'toggle' },
      { key: 'ga4Id', label: 'Google Analytics 4 衡量 ID', type: 'text', placeholder: 'G-XXXXXXXXXX' },
      { key: 'baiduId', label: '百度统计站点 ID', type: 'text', placeholder: 'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx' },
      { key: 'customHeadHtml', label: '自定义 head 统计代码', type: 'textarea', wide: true, hint: '原样注入 <head>，例如其他第三方统计脚本' },
      { key: 'customBodyHtml', label: '自定义 body 统计代码', type: 'textarea', wide: true, hint: '原样注入 <body> 末尾' },
    ],
  },
  {
    key: 'sla',
    label: 'SLA 与服务等级',
    description: '服务可用性目标、工单首次响应与解决时限；时限将在公开 /sla 页面与工单 SLA 计算中生效。',
    fields: [
      { key: 'availabilityTarget', label: '可用性目标', type: 'text', placeholder: '99.9%' },
      { key: 'supportHours', label: '支持服务时间', type: 'text', wide: true },
      { key: 'urgentResponseMinutes', label: '紧急工单首次响应（分钟）', type: 'number' },
      { key: 'highResponseMinutes', label: '高优先级首次响应（分钟）', type: 'number' },
      { key: 'normalResponseMinutes', label: '普通优先级首次响应（分钟）', type: 'number' },
      { key: 'lowResponseMinutes', label: '低优先级首次响应（分钟）', type: 'number' },
      { key: 'urgentResolveMinutes', label: '紧急工单解决时限（分钟）', type: 'number' },
      { key: 'highResolveMinutes', label: '高优先级解决时限（分钟）', type: 'number' },
      { key: 'normalResolveMinutes', label: '普通优先级解决时限（分钟）', type: 'number' },
      { key: 'lowResolveMinutes', label: '低优先级解决时限（分钟）', type: 'number' },
      { key: 'statusPageEnabled', label: '启用公开状态页 /status', type: 'toggle' },
      { key: 'policyNote', label: 'SLA 适用范围说明', type: 'textarea', wide: true },
    ],
  },
  {
    key: 'auth',
    label: '注册与登录',
    description: '注册开关、邮箱验证、密码策略与会话有效期。',
    fields: [
      { key: 'registrationEnabled', label: '开放新用户注册', type: 'toggle' },
      { key: 'emailVerificationRequired', label: '要求邮箱验证后才能使用', type: 'toggle' },
      { key: 'passwordMinLength', label: '密码最小长度（8-32）', type: 'number' },
      { key: 'sessionTtlDays', label: '登录会话有效期（天）', type: 'number' },
      { key: 'allowDemoAccounts', label: '允许演示账号登录', type: 'toggle', hint: '生产环境建议关闭' },
      { key: 'termsRequireReaccept', label: '法务更新后要求重新同意', type: 'toggle' },
    ],
  },
  {
    key: 'ai',
    label: 'AI 模型',
    description: 'OpenAI 兼容模型接入配置，用于 AI 用例与缺陷分析生成。',
    fields: [
      { key: 'enabled', label: '启用 AI 生成', type: 'toggle' },
      { key: 'baseUrl', label: 'API Base URL', type: 'text', wide: true, placeholder: 'https://api.openai.com/v1' },
      { key: 'model', label: '模型名称', type: 'text', placeholder: 'gpt-4o-mini' },
      { key: 'apiKey', label: 'API Key', type: 'password', hint: '加密存储，留空表示保持原密钥不变' },
      { key: 'fallbackToRule', label: 'AI 不可用时回退规则生成', type: 'toggle' },
    ],
  },
  {
    key: 'ops',
    label: '运维与安全',
    description: '维护模式、上传限制、队列并发、运维告警邮箱与备份提示。',
    fields: [
      { key: 'maintenanceMode', label: '开启维护模式', type: 'toggle', hint: '开启后非管理员访问业务接口将返回维护提示，请谨慎操作' },
      { key: 'maintenanceMessage', label: '维护提示文案', type: 'textarea', wide: true },
      { key: 'maxUploadMb', label: '单文件上传上限（MB）', type: 'number' },
      { key: 'queueConcurrency', label: '执行队列并发数', type: 'number', hint: '修改后需重启 Worker 进程生效' },
      { key: 'adminAlertEmail', label: '运维告警邮箱', type: 'text' },
      { key: 'analyticsProvider', label: '分析标识 / 备用渠道', type: 'text' },
      { key: 'backupNote', label: '备份说明', type: 'textarea', wide: true, hint: '供运维团队查看的备份规范提示' },
    ],
  },
];

interface AdminSettingsResponse {
  categories: Array<{ key: string; label: string; description: string }>;
  items: Record<string, { category: string; values: Record<string, unknown>; secretConfigured: Record<string, boolean> }>;
}

type FormValues = Record<string, string | boolean>;

function toFormValues(fields: FieldDef[], raw: Record<string, unknown>): FormValues {
  const result: FormValues = {};
  for (const field of fields) {
    const value = raw[field.key];
    if (field.type === 'toggle') {
      result[field.key] = Boolean(value);
    } else if (field.type === 'password') {
      // 密码类字段不回填掩码，留空表示保持不变
      result[field.key] = '';
    } else {
      result[field.key] = value === null || value === undefined ? '' : String(value);
    }
  }
  return result;
}

export default function AdminSettingsPage() {
  const [active, setActive] = useState(FIELD_CONFIG[0].key);
  const [items, setItems] = useState<Record<string, { values: Record<string, unknown>; secretConfigured: Record<string, boolean> }>>({});
  const [drafts, setDrafts] = useState<Record<string, FormValues>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState<Record<string, boolean>>({});
  const [testTo, setTestTo] = useState('');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ status: string; provider?: string; error?: string | null } | null>(null);

  const applyResponse = useCallback((data: AdminSettingsResponse) => {
    setItems(data.items);
    const nextDrafts: Record<string, FormValues> = {};
    for (const category of FIELD_CONFIG) {
      const raw = data.items?.[category.key]?.values || {};
      nextDrafts[category.key] = toFormValues(category.fields, raw);
    }
    setDrafts(nextDrafts);
    setDirty({});
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/settings', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || '加载配置失败');
      applyResponse(json.data as AdminSettingsResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载配置失败');
    } finally {
      setLoading(false);
    }
  }, [applyResponse]);

  useEffect(() => {
    void load();
  }, [load]);

  const currentCategory = useMemo(() => FIELD_CONFIG.find((item) => item.key === active) || FIELD_CONFIG[0], [active]);
  const currentDraft = drafts[active] || {};
  const currentSecrets = items[active]?.secretConfigured || {};

  const updateField = (key: string, value: string | boolean) => {
    setDrafts((prev) => ({ ...prev, [active]: { ...(prev[active] || {}), [key]: value } }));
    setDirty((prev) => ({ ...prev, [active]: true }));
  };

  const handleSave = async () => {
    const category = currentCategory;
    const draft = drafts[category.key] || {};
    const values: Record<string, unknown> = {};
    for (const field of category.fields) {
      const value = draft[field.key];
      if (field.type === 'password') {
        // 留空表示保持原有密钥，不向后端提交
        if (typeof value === 'string' && value.trim() === '') continue;
        values[field.key] = String(value).trim();
      } else if (field.type === 'number') {
        const raw = String(value ?? '').trim();
        if (raw === '') continue;
        values[field.key] = Number(raw);
      } else if (field.type === 'toggle') {
        values[field.key] = Boolean(value);
      } else {
        values[field.key] = String(value ?? '').trim();
      }
    }
    setSaving(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category: category.key, values }),
      });
      const json = await res.json();
      if (!res.ok) {
        const issue = Array.isArray(json?.error?.details) ? json.error.details[0] : null;
        const detail = issue ? `（${issue.path?.join('.') || ''} ${issue.message || ''}）` : '';
        throw new Error(`${json?.error?.message || '保存失败'}${detail}`);
      }
      const updated = json.data as { values: Record<string, unknown>; secretConfigured: Record<string, boolean> };
      setItems((prev) => ({ ...prev, [category.key]: { values: updated.values, secretConfigured: updated.secretConfigured } }));
      setDrafts((prev) => ({ ...prev, [category.key]: toFormValues(category.fields, updated.values) }));
      setDirty((prev) => ({ ...prev, [category.key]: false }));
      toast.success(`「${category.label}」已保存并生效`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const handleTestEmail = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/admin/email-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(testTo.trim() ? { to: testTo.trim() } : {}),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || '测试发信失败');
      const data = json.data as { status: string; provider?: string; error?: string | null };
      setTestResult(data);
      if (data.status === 'SENT') toast.success('测试邮件已通过真实通道投递');
      else if (data.status === 'LOGGED') toast.warning('当前为日志模式，已记录邮件但未真实投递');
      else toast.error(data.error || `发送结果：${data.status}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '测试发信失败');
    } finally {
      setTesting(false);
    }
  };

  if (loading) return <AdminLoading />;
  if (error) {
    return (
      <div className="space-y-4">
        <AdminHeader title="系统配置中心" description="平台所有可运营配置均在此维护，保存后即时生效。" />
        <AdminError message={error} onRetry={() => void load()} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <AdminHeader
        title="系统配置中心"
        description="平台所有可运营配置均在此维护，包括站点备案、计费支付、邮件服务、统计代码、SLA、注册登录、AI 模型与运维安全等；保存后即时生效（队列并发需重启 Worker）。"
        actions={
          <Button variant="outline" size="sm" onClick={() => void load()}>
            <RefreshCw className="mr-1.5 h-4 w-4" />重新加载
          </Button>
        }
      />

      <div className="rounded-card border border-line bg-card px-4 py-3 text-[12.5px] leading-relaxed text-muted">
        计费套餐的价格、配额与上下架状态请前往{' '}
        <Link href="/admin/plans" className="text-brand underline underline-offset-2">
          计费套餐
        </Link>{' '}
        管理；法务文档与隐私版本请前往{' '}
        <Link href="/admin/content" className="text-brand underline underline-offset-2">
          内容合规
        </Link>{' '}
        管理。
      </div>

      <div className="grid gap-5 lg:grid-cols-[240px_1fr]">
        <aside className="h-fit overflow-hidden rounded-card border border-line bg-card">
          {FIELD_CONFIG.map((category) => {
            const isActive = category.key === active;
            return (
              <button
                key={category.key}
                type="button"
                onClick={() => setActive(category.key)}
                className={cn(
                  'flex w-full items-center justify-between gap-2 border-b border-line px-4 py-3 text-left text-[13px] transition last:border-b-0',
                  isActive ? 'bg-hover text-ink' : 'text-muted hover:bg-hover/60 hover:text-ink',
                )}
              >
                <span className="font-medium">{category.label}</span>
                {dirty[category.key] ? <Pill tone="amber">未保存</Pill> : null}
              </button>
            );
          })}
        </aside>

        <section className="rounded-card border border-line bg-card p-5">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
            <div>
              <h2 className="text-[16px] font-semibold text-ink">{currentCategory.label}</h2>
              <p className="mt-1 text-[12.5px] text-muted">{currentCategory.description}</p>
            </div>
            {dirty[currentCategory.key] ? <Pill tone="amber">有未保存更改</Pill> : <Pill tone="green">已同步</Pill>}
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {currentCategory.fields.map((field) => {
              const value = currentDraft[field.key];
              if (field.type === 'toggle') {
                const checked = Boolean(value);
                return (
                  <label
                    key={field.key}
                    className={cn(
                      'flex cursor-pointer items-start justify-between gap-3 rounded-control border border-line bg-canvas/40 px-3 py-3',
                      field.wide ? 'md:col-span-2' : '',
                    )}
                  >
                    <span>
                      <span className="block text-[13px] text-ink">{field.label}</span>
                      {field.hint ? <span className="mt-0.5 block text-[11.5px] leading-relaxed text-muted">{field.hint}</span> : null}
                    </span>
                    <span className="relative mt-0.5 inline-flex shrink-0 items-center">
                      <input
                        type="checkbox"
                        className="peer sr-only"
                        checked={checked}
                        onChange={(e) => updateField(field.key, e.target.checked)}
                      />
                      <span className="h-5 w-9 rounded-full bg-hover transition peer-checked:bg-brand" />
                      <span className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white transition peer-checked:translate-x-4" />
                    </span>
                  </label>
                );
              }
              return (
                <div key={field.key} className={field.wide || field.type === 'textarea' ? 'md:col-span-2' : ''}>
                  <label className="mb-1.5 block text-[12.5px] font-medium text-ink" htmlFor={`setting-${currentCategory.key}-${field.key}`}>
                    {field.label}
                  </label>
                  {field.type === 'textarea' ? (
                    <textarea
                      id={`setting-${currentCategory.key}-${field.key}`}
                      rows={field.key.toLowerCase().includes('html') ? 5 : 3}
                      className={cn(TEXTAREA_CLASS, field.key.toLowerCase().includes('html') ? 'font-mono text-[12px]' : '')}
                      value={String(value ?? '')}
                      placeholder={field.placeholder}
                      onChange={(e) => updateField(field.key, e.target.value)}
                    />
                  ) : field.type === 'select' ? (
                    <select
                      id={`setting-${currentCategory.key}-${field.key}`}
                      className={cn(SELECT_CLASS, 'w-full')}
                      value={String(value ?? '')}
                      onChange={(e) => updateField(field.key, e.target.value)}
                    >
                      {(field.options || []).map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <Input
                      id={`setting-${currentCategory.key}-${field.key}`}
                      type={field.type === 'password' ? 'password' : field.type === 'number' ? 'number' : 'text'}
                      value={String(value ?? '')}
                      placeholder={
                        field.type === 'password'
                          ? currentSecrets[field.key]
                            ? '已配置（留空保持不变）'
                            : '尚未配置'
                          : field.placeholder
                      }
                      autoComplete="new-password"
                      onChange={(e) => updateField(field.key, e.target.value)}
                    />
                  )}
                  {field.hint ? <p className="mt-1 text-[11.5px] leading-relaxed text-muted">{field.hint}</p> : null}
                </div>
              );
            })}
          </div>

          {currentCategory.key === 'email' ? (
            <div className="mt-6 rounded-control border border-line bg-canvas/40 p-4">
              <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-[220px] flex-1">
                  <label className="mb-1.5 block text-[12.5px] font-medium text-ink" htmlFor="email-test-to">
                    测试收件邮箱（留空则发送给当前管理员）
                  </label>
                  <Input
                    id="email-test-to"
                    type="email"
                    value={testTo}
                    placeholder="your-name@company.com"
                    onChange={(e) => setTestTo(e.target.value)}
                  />
                </div>
                <Button variant="secondary" onClick={() => void handleTestEmail()} disabled={testing}>
                  {testing ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Mail className="mr-1.5 h-4 w-4" />}
                  发送测试邮件
                </Button>
              </div>
              <p className="mt-2 text-[11.5px] text-muted">测试发信读取已保存的邮件配置，请先点击下方「保存配置」后再测试；结果会同步记录到邮件日志。</p>
              {testResult ? (
                <div
                  className={cn(
                    'mt-3 flex items-start gap-2 rounded-control border px-3 py-2 text-[12.5px]',
                    testResult.status === 'SENT'
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                      : testResult.status === 'LOGGED'
                        ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                        : 'border-red-500/30 bg-red-500/10 text-red-200',
                  )}
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    发送结果：{testResult.status}（通道：{testResult.provider || '-'}）
                    {testResult.error ? `；错误信息：${testResult.error}` : ''}
                  </span>
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-line pt-4">
            <Button
              variant="ghost"
              size="sm"
              disabled={!dirty[currentCategory.key] || saving}
              onClick={() => {
                const raw = items[currentCategory.key]?.values || {};
                setDrafts((prev) => ({ ...prev, [currentCategory.key]: toFormValues(currentCategory.fields, raw) }));
                setDirty((prev) => ({ ...prev, [currentCategory.key]: false }));
              }}
            >
              放弃修改
            </Button>
            <Button onClick={() => void handleSave()} disabled={saving}>
              {saving ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Save className="mr-1.5 h-4 w-4" />}
              保存配置
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}
