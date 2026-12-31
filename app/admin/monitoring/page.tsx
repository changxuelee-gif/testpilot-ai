'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ChevronLeft, ChevronRight, RefreshCw, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  AdminEmpty,
  AdminError,
  AdminHeader,
  AdminLoading,
  Pill,
  SELECT_CLASS,
  TABLE_CLASS,
  TD_CLASS,
  TH_CLASS,
  THEAD_CLASS,
} from '@/components/domain/admin-ui';

interface EmailLogRow {
  id: string;
  toEmail: string;
  subject: string;
  template: string | null;
  provider: string;
  status: string;
  error: string | null;
  createdAt: string;
}

interface AuditRow {
  id: string;
  actorEmail: string | null;
  action: string;
  target: string;
  metadata: Record<string, unknown>;
  ip: string | null;
  createdAt: string;
}

interface Health {
  status: string;
  timestamp: string;
  env: string;
  appUrl: string;
  db: { ok: boolean; latencyMs: number; error?: string };
  redis: { configured: boolean; ok: boolean; latencyMs?: number };
  queue: { mode: string; waiting?: number; active?: number; completed?: number; failed?: number };
  email: { enabled: boolean; provider: string; realConfigured: boolean };
  ai: { enabled: boolean; model: string | null; configured: boolean };
}

const EMAIL_STATUS: Record<string, { label: string; tone: 'green' | 'amber' | 'red' | 'muted' }> = {
  SENT: { label: '已投递', tone: 'green' },
  LOGGED: { label: '仅记录日志', tone: 'amber' },
  FAILED: { label: '发送失败', tone: 'red' },
  SKIPPED: { label: '已跳过', tone: 'muted' },
};

const TEMPLATE_OPTIONS = [
  'test_email',
  'verify_email',
  'password_reset',
  'team_invite',
  'task_completed',
  'defect_assigned',
  'ticket_created',
  'ticket_reply',
  'order_paid',
  'invoice_issued',
  'data_request_update',
];

function fmt(value?: string | null) {
  if (!value) return '-';
  return new Date(value).toLocaleString('zh-CN', { hour12: false });
}

export default function AdminMonitoringPage() {
  const [tab, setTab] = useState<'health' | 'emails' | 'audit'>('health');

  // 健康状态
  const [health, setHealth] = useState<Health | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);
  const [healthError, setHealthError] = useState<string | null>(null);

  // 邮件日志
  const [emailRows, setEmailRows] = useState<EmailLogRow[]>([]);
  const [emailTotal, setEmailTotal] = useState(0);
  const [emailPage, setEmailPage] = useState(1);
  const [emailStatus, setEmailStatus] = useState('');
  const [emailTemplate, setEmailTemplate] = useState('');
  const [emailQuery, setEmailQuery] = useState('');
  const [emailApplied, setEmailApplied] = useState('');
  const [emailLoading, setEmailLoading] = useState(true);
  const [emailError, setEmailError] = useState<string | null>(null);

  // 审计日志
  const [auditRows, setAuditRows] = useState<AuditRow[]>([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditPage, setAuditPage] = useState(1);
  const [auditQuery, setAuditQuery] = useState('');
  const [auditApplied, setAuditApplied] = useState('');
  const [auditLoading, setAuditLoading] = useState(true);
  const [auditError, setAuditError] = useState<string | null>(null);

  const loadHealth = useCallback(async () => {
    setHealthLoading(true);
    setHealthError(null);
    try {
      const res = await fetch('/api/admin/overview', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || '加载系统健康失败');
      setHealth(json.data.health as Health);
    } catch (err) {
      setHealthError(err instanceof Error ? err.message : '加载系统健康失败');
    } finally {
      setHealthLoading(false);
    }
  }, []);

  const loadEmails = useCallback(async () => {
    setEmailLoading(true);
    setEmailError(null);
    try {
      const params = new URLSearchParams({ page: String(emailPage), pageSize: '30' });
      if (emailStatus) params.set('status', emailStatus);
      if (emailTemplate) params.set('template', emailTemplate);
      if (emailApplied) params.set('q', emailApplied);
      const res = await fetch(`/api/admin/email-logs?${params.toString()}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || '加载邮件日志失败');
      setEmailRows(json.data as EmailLogRow[]);
      setEmailTotal(Number(json.total || 0));
    } catch (err) {
      setEmailError(err instanceof Error ? err.message : '加载邮件日志失败');
    } finally {
      setEmailLoading(false);
    }
  }, [emailPage, emailStatus, emailTemplate, emailApplied]);

  const loadAudit = useCallback(async () => {
    setAuditLoading(true);
    setAuditError(null);
    try {
      const params = new URLSearchParams({ page: String(auditPage), pageSize: '30' });
      if (auditApplied) params.set('q', auditApplied);
      const res = await fetch(`/api/admin/audit?${params.toString()}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || '加载审计日志失败');
      setAuditRows(json.data as AuditRow[]);
      setAuditTotal(Number(json.total || 0));
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : '加载审计日志失败');
    } finally {
      setAuditLoading(false);
    }
  }, [auditPage, auditApplied]);

  useEffect(() => {
    void loadHealth();
  }, [loadHealth]);

  useEffect(() => {
    void loadEmails();
  }, [loadEmails]);

  useEffect(() => {
    void loadAudit();
  }, [loadAudit]);

  const emailPageCount = Math.max(1, Math.ceil(emailTotal / 30));
  const auditPageCount = Math.max(1, Math.ceil(auditTotal / 30));

  return (
    <div className="space-y-5">
      <AdminHeader
        title="监控与日志"
        description="查看系统运行健康状态、邮件发送记录与管理员操作审计日志，快速定位依赖故障与合规溯源。"
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void loadHealth();
              void loadEmails();
              void loadAudit();
            }}
          >
            <RefreshCw className="mr-1.5 h-4 w-4" />刷新全部
          </Button>
        }
      />

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['health', '系统健康'],
            ['emails', '邮件日志'],
            ['audit', '管理员审计'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={
              tab === key
                ? 'rounded-full border border-brand/50 bg-brand/15 px-4 py-1.5 text-[12.5px] text-brand'
                : 'rounded-full border border-line bg-card px-4 py-1.5 text-[12.5px] text-muted hover:bg-hover hover:text-ink'
            }
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'health' ? (
        healthLoading ? (
          <AdminLoading />
        ) : healthError ? (
          <AdminError message={healthError} onRetry={() => void loadHealth()} />
        ) : health ? (
          <div className="space-y-5">
            <div className="rounded-card border border-line bg-card p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-[15px] font-semibold text-ink">整体运行状态</h2>
                  <p className="mt-1 text-[12px] text-muted">
                    检查时间：{fmt(health.timestamp)} · 运行环境：{health.env} · 站点地址：{health.appUrl}
                  </p>
                </div>
                <Pill tone={health.status === 'ok' ? 'green' : 'amber'}>{health.status === 'ok' ? '运行正常' : '存在降级依赖'}</Pill>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <div className="rounded-card border border-line bg-card p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-medium text-ink">MySQL 数据库</span>
                  <Pill tone={health.db.ok ? 'green' : 'red'}>{health.db.ok ? '正常' : '异常'}</Pill>
                </div>
                <p className="mt-2 text-[12.5px] text-muted">响应延迟：{health.db.latencyMs} ms</p>
                {health.db.error ? <p className="mt-1 break-all text-[12px] text-red-300">{health.db.error}</p> : null}
              </div>
              <div className="rounded-card border border-line bg-card p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-medium text-ink">Redis 缓存 / 队列</span>
                  <Pill tone={!health.redis.configured ? 'muted' : health.redis.ok ? 'green' : 'red'}>
                    {!health.redis.configured ? '未配置' : health.redis.ok ? '正常' : '异常'}
                  </Pill>
                </div>
                <p className="mt-2 text-[12.5px] text-muted">
                  {health.redis.configured ? `连接延迟：${health.redis.latencyMs ?? '-'} ms` : '未配置 REDIS_URL，限流与队列将回退到单机内存模式'}
                </p>
              </div>
              <div className="rounded-card border border-line bg-card p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-medium text-ink">任务队列</span>
                  <Pill tone={health.queue.mode === 'redis' ? 'green' : 'amber'}>
                    {health.queue.mode === 'redis' ? 'BullMQ / Redis' : '进程内回退'}
                  </Pill>
                </div>
                <p className="mt-2 text-[12.5px] text-muted">
                  {health.queue.mode === 'redis'
                    ? `等待 ${health.queue.waiting ?? 0} · 执行中 ${health.queue.active ?? 0} · 已完成 ${health.queue.completed ?? 0} · 失败 ${health.queue.failed ?? 0}`
                    : '建议生产环境配置 REDIS_URL 并运行独立 Worker（npm run worker）'}
                </p>
              </div>
              <div className="rounded-card border border-line bg-card p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-medium text-ink">邮件服务</span>
                  <Pill tone={health.email.realConfigured ? 'green' : health.email.enabled ? 'amber' : 'muted'}>
                    {health.email.realConfigured ? '真实通道已配置' : health.email.enabled ? '已启用未配置密钥' : '日志模式'}
                  </Pill>
                </div>
                <p className="mt-2 text-[12.5px] text-muted">当前通道：{health.email.provider}</p>
                <button type="button" className="mt-2 text-[12px] text-brand underline underline-offset-2" onClick={() => setTab('emails')}>
                  查看邮件发送记录
                </button>
              </div>
              <div className="rounded-card border border-line bg-card p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-medium text-ink">AI 模型</span>
                  <Pill tone={health.ai.configured ? 'green' : health.ai.enabled ? 'amber' : 'muted'}>
                    {health.ai.configured ? '已配置' : health.ai.enabled ? '未配置密钥' : '已关闭'}
                  </Pill>
                </div>
                <p className="mt-2 text-[12.5px] text-muted">模型：{health.ai.model || '-'}</p>
              </div>
            </div>
          </div>
        ) : null
      ) : null}

      {tab === 'emails' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 rounded-card border border-line bg-card p-3">
            <select
              className={SELECT_CLASS}
              value={emailStatus}
              onChange={(e) => {
                setEmailStatus(e.target.value);
                setEmailPage(1);
              }}
            >
              <option value="">全部状态</option>
              <option value="SENT">已投递</option>
              <option value="LOGGED">仅记录日志</option>
              <option value="FAILED">发送失败</option>
              <option value="SKIPPED">已跳过</option>
            </select>
            <select
              className={SELECT_CLASS}
              value={emailTemplate}
              onChange={(e) => {
                setEmailTemplate(e.target.value);
                setEmailPage(1);
              }}
            >
              <option value="">全部模板</option>
              {TEMPLATE_OPTIONS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
            <form
              className="flex flex-1 items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                setEmailPage(1);
                setEmailApplied(emailQuery.trim());
              }}
            >
              <Input
                className="max-w-xs"
                value={emailQuery}
                placeholder="搜索收件邮箱或主题"
                onChange={(e) => setEmailQuery(e.target.value)}
              />
              <Button type="submit" variant="secondary" size="sm">
                <Search className="mr-1.5 h-4 w-4" />搜索
              </Button>
            </form>
          </div>

          {emailLoading ? (
            <AdminLoading />
          ) : emailError ? (
            <AdminError message={emailError} onRetry={() => void loadEmails()} />
          ) : (
            <div className="overflow-hidden rounded-card border border-line bg-card">
              <div className="overflow-x-auto">
                <table className={TABLE_CLASS}>
                  <thead className={THEAD_CLASS}>
                    <tr>
                      <th className={TH_CLASS}>时间</th>
                      <th className={TH_CLASS}>收件人</th>
                      <th className={TH_CLASS}>主题</th>
                      <th className={TH_CLASS}>模板</th>
                      <th className={TH_CLASS}>通道</th>
                      <th className={TH_CLASS}>状态</th>
                      <th className={TH_CLASS}>错误信息</th>
                    </tr>
                  </thead>
                  <tbody>
                    {emailRows.length === 0 ? (
                      <tr>
                        <td colSpan={7}>
                          <AdminEmpty>暂无邮件发送记录</AdminEmpty>
                        </td>
                      </tr>
                    ) : (
                      emailRows.map((row) => {
                        const statusMeta = EMAIL_STATUS[row.status] || { label: row.status, tone: 'muted' as const };
                        return (
                          <tr key={row.id} className="border-t border-line align-top">
                            <td className={TD_CLASS + ' whitespace-nowrap text-muted'}>{fmt(row.createdAt)}</td>
                            <td className={TD_CLASS + ' break-all text-ink'}>{row.toEmail}</td>
                            <td className={TD_CLASS + ' max-w-[280px] break-words text-ink'}>{row.subject}</td>
                            <td className={TD_CLASS + ' text-muted'}>{row.template || '-'}</td>
                            <td className={TD_CLASS + ' text-muted'}>{row.provider}</td>
                            <td className={TD_CLASS}>
                              <Pill tone={statusMeta.tone}>{statusMeta.label}</Pill>
                            </td>
                            <td className={TD_CLASS + ' max-w-[260px] break-words text-red-300'}>{row.error || '-'}</td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-between border-t border-line px-4 py-3 text-[12px] text-muted">
                <span>
                  共 {emailTotal} 条 · 第 {emailPage} / {emailPageCount} 页
                </span>
                <div className="flex items-center gap-2">
                  <Button variant="ghost" size="sm" disabled={emailPage <= 1} onClick={() => setEmailPage((p) => Math.max(1, p - 1))}>
                    <ChevronLeft className="h-4 w-4" />上一页
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={emailPage >= emailPageCount}
                    onClick={() => setEmailPage((p) => Math.min(emailPageCount, p + 1))}
                  >
                    下一页<ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : null}

      {tab === 'audit' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 rounded-card border border-line bg-card p-3">
            <form
              className="flex flex-1 items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                setAuditPage(1);
                setAuditApplied(auditQuery.trim());
              }}
            >
              <Input
                className="max-w-sm"
                value={auditQuery}
                placeholder="搜索操作类型、管理员邮箱或操作对象"
                onChange={(e) => setAuditQuery(e.target.value)}
              />
              <Button type="submit" variant="secondary" size="sm">
                <Search className="mr-1.5 h-4 w-4" />搜索
              </Button>
            </form>
          </div>

          {auditLoading ? (
            <AdminLoading />
          ) : auditError ? (
            <AdminError message={auditError} onRetry={() => void loadAudit()} />
          ) : (
            <div className="overflow-hidden rounded-card border border-line bg-card">
              <div className="overflow-x-auto">
                <table className={TABLE_CLASS}>
                  <thead className={THEAD_CLASS}>
                    <tr>
                      <th className={TH_CLASS}>时间</th>
                      <th className={TH_CLASS}>管理员</th>
                      <th className={TH_CLASS}>操作</th>
                      <th className={TH_CLASS}>对象</th>
                      <th className={TH_CLASS}>详情</th>
                      <th className={TH_CLASS}>IP</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditRows.length === 0 ? (
                      <tr>
                        <td colSpan={6}>
                          <AdminEmpty>暂无审计日志</AdminEmpty>
                        </td>
                      </tr>
                    ) : (
                      auditRows.map((row) => (
                        <tr key={row.id} className="border-t border-line align-top">
                          <td className={TD_CLASS + ' whitespace-nowrap text-muted'}>{fmt(row.createdAt)}</td>
                          <td className={TD_CLASS + ' break-all text-ink'}>{row.actorEmail || '-'}</td>
                          <td className={TD_CLASS + ' whitespace-nowrap'}>
                            <Pill tone="blue">{row.action}</Pill>
                          </td>
                          <td className={TD_CLASS + ' max-w-[220px] break-all text-muted'}>{row.target}</td>
                          <td className={TD_CLASS + ' max-w-[320px] break-all font-mono text-[11.5px] text-muted'}>
                            {Object.keys(row.metadata || {}).length ? JSON.stringify(row.metadata) : '-'}
                          </td>
                          <td className={TD_CLASS + ' whitespace-nowrap text-muted'}>{row.ip || '-'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-between border-t border-line px-4 py-3 text-[12px] text-muted">
                <span>
                  共 {auditTotal} 条 · 第 {auditPage} / {auditPageCount} 页
                </span>
                <div className="flex items-center gap-2">
                  <Button variant="ghost" size="sm" disabled={auditPage <= 1} onClick={() => setAuditPage((p) => Math.max(1, p - 1))}>
                    <ChevronLeft className="h-4 w-4" />上一页
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={auditPage >= auditPageCount}
                    onClick={() => setAuditPage((p) => Math.min(auditPageCount, p + 1))}
                  >
                    下一页<ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
