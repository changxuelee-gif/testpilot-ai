'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { AlertTriangle, Cookie, Database, Download, FileText, Loader2, Lock, RefreshCw, ShieldCheck, Trash2, UserX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { readConsentCookie } from '@/components/domain/analytics';

interface DataRequestRow {
  id: string;
  requestNo: string;
  type: string;
  status: string;
  note: string | null;
  handledAt: string | null;
  createdAt: string;
}

const TYPE_LABELS: Record<string, string> = {
  EXPORT: '数据导出',
  DELETE: '数据删除',
  DELETE_ACCOUNT: '账号注销',
  CORRECT: '数据更正',
};

const STATUS_LABELS: Record<string, string> = {
  PENDING: '待处理',
  PROCESSING: '处理中',
  COMPLETED: '已完成',
  REJECTED: '已驳回',
};

export default function PrivacySettingsPage() {
  const [requests, setRequests] = useState<DataRequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [requestType, setRequestType] = useState<'DELETE_ACCOUNT' | 'DELETE' | 'CORRECT'>('DELETE_ACCOUNT');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [consent, setConsent] = useState<{ choice: string; analytics: boolean } | null>(null);
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/privacy/requests', { cache: 'no-store' });
      const payload = (await response.json()) as { data?: DataRequestRow[]; error?: { message?: string } };
      if (!response.ok) {
        toast.error(payload.error?.message || '加载数据请求失败');
        return;
      }
      setRequests(payload.data || []);
    } catch {
      toast.error('加载数据请求失败，请检查网络');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setConsent(readConsentCookie());
    void load();
  }, [load]);

  async function downloadExport() {
    setExporting(true);
    try {
      const response = await fetch('/api/privacy/export', { cache: 'no-store' });
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as { error?: { message?: string } };
        toast.error(payload.error?.message || '导出个人数据失败');
        return;
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const disposition = response.headers.get('content-disposition') || '';
      const match = disposition.match(/filename="([^"]+)"/);
      link.href = url;
      link.download = match?.[1] || 'testpilot-personal-data.json';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success('个人数据已导出，并通过审计日志记录');
    } catch {
      toast.error('导出失败，请稍后重试');
    } finally {
      setExporting(false);
    }
  }

  async function chooseConsent(analytics: boolean) {
    try {
      const response = await fetch('/api/consent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ analytics }),
      });
      if (!response.ok) {
        toast.error('更新 Cookie 偏好失败');
        return;
      }
      document.cookie = `tp_consent=${analytics ? 'all' : 'essential'}; path=/; max-age=${60 * 60 * 24 * 180}; SameSite=Lax`;
      setConsent({ choice: analytics ? 'all' : 'essential', analytics });
      window.dispatchEvent(new CustomEvent('tp-consent-changed'));
      toast.success(analytics ? '已开启分析类 Cookie' : '已关闭非必要 Cookie，仅保留必要 Cookie');
    } catch {
      toast.error('更新失败，请稍后重试');
    }
  }

  async function submitRequest(event: React.FormEvent) {
    event.preventDefault();
    if (requestType === 'CORRECT' && note.trim().length < 5) {
      toast.error('数据更正请求请说明需要更正的内容（至少 5 个字符）');
      return;
    }
    if (requestType === 'DELETE_ACCOUNT' && note.trim().length < 5) {
      toast.error('账号注销请求请填写注销原因或确认信息（至少 5 个字符）');
      return;
    }
    const confirmText =
      requestType === 'DELETE_ACCOUNT'
        ? '账号注销后，您的个人信息将被匿名化、登录凭据将失效且无法恢复。团队内资产归属保持不变。确定提交注销申请吗？'
        : '确定提交该数据请求吗？';
    if (!window.confirm(confirmText)) return;
    setSubmitting(true);
    try {
      const response = await fetch('/api/privacy/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: requestType, note: note.trim() || undefined }),
      });
      const payload = (await response.json()) as { data?: { requestNo: string }; error?: { message?: string; details?: Array<{ message: string }> } };
      if (!response.ok) {
        toast.error(payload.error?.details?.[0]?.message || payload.error?.message || '提交数据请求失败');
        return;
      }
      toast.success(`数据请求 ${payload.data?.requestNo || ''} 已提交，平台将按流程处理并通过邮件通知`);
      setNote('');
      await load();
    } catch {
      toast.error('提交失败，请稍后重试');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[22px] font-semibold text-ink">隐私与数据</h1>
        <p className="mt-1 text-[12.5px] text-muted">管理您的个人数据导出、数据更正/删除/账号注销请求以及 Cookie 授权偏好。</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-card border border-line bg-card p-5">
          <div className="flex items-center gap-2 text-[14px] font-medium text-ink">
            <Download className="h-4 w-4 text-cyan-300" /> 导出个人数据
          </div>
          <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
            依据《个人信息保护法》与隐私政策，您可一键导出平台持有的个人数据包（JSON 格式），包含账号资料、团队成员关系、同意记录、数据请求、工单沟通、创建的任务与缺陷等。
          </p>
          <Button className="mt-4" variant="secondary" disabled={exporting} onClick={() => void downloadExport()}>
            {exporting ? <Loader2 className="animate-spin" /> : <Download />} {exporting ? '正在生成…' : '下载我的数据副本'}
          </Button>
          <p className="mt-2 text-[11.5px] text-muted">导出操作将记录在团队审计日志中。</p>
        </div>

        <div className="rounded-card border border-line bg-card p-5">
          <div className="flex items-center gap-2 text-[14px] font-medium text-ink">
            <Cookie className="h-4 w-4 text-cyan-300" /> Cookie 授权偏好
          </div>
          <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
            必要 Cookie 用于登录会话与安全校验，始终启用；分析类 Cookie 用于统计访问与优化产品，仅在您同意后启用。
          </p>
          <div className="mt-3 rounded-control border border-line bg-sidebar/40 px-3 py-2 text-[12.5px]">
            当前状态：
            {consent ? (
              <span className={consent.analytics ? 'text-emerald-200' : 'text-amber-200'}>
                {consent.analytics ? '已接受全部分析类 Cookie' : '仅必要 Cookie（未开启分析）'}
              </span>
            ) : (
              <span className="text-muted">尚未选择（默认仅必要 Cookie 生效）</span>
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant={consent?.analytics ? 'primary' : 'outline'} onClick={() => void chooseConsent(true)}>
              <ShieldCheck /> 接受全部
            </Button>
            <Button size="sm" variant={!consent?.analytics ? 'primary' : 'outline'} onClick={() => void chooseConsent(false)}>
              仅必要 Cookie
            </Button>
          </div>
        </div>
      </div>

      <div className="rounded-card border border-line bg-card p-5">
        <div className="flex items-center gap-2 text-[14px] font-medium text-ink">
          <UserX className="h-4 w-4 text-cyan-300" /> 提交数据请求（更正 / 删除 / 账号注销）
        </div>
        <p className="mt-2 text-[12px] leading-relaxed text-muted">
          提交后由平台管理员在后台审核处理：更正请求完成时通知您；删除/注销请求完成后将对您的账号资料匿名化，并失效登录凭据与未使用令牌，处理结果通过邮件告知。
        </p>
        <form onSubmit={submitRequest} className="mt-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            {(
              [
                { value: 'CORRECT', label: '数据更正', desc: '更正姓名、邮箱等不准确信息', icon: FileText },
                { value: 'DELETE', label: '数据删除', desc: '删除特定个人数据', icon: Trash2 },
                { value: 'DELETE_ACCOUNT', label: '账号注销', desc: '匿名化账号并停用登录', icon: UserX },
              ] as const
            ).map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setRequestType(item.value)}
                className={cn(
                  'rounded-card border p-3 text-left transition-colors',
                  requestType === item.value ? 'border-brand/60 bg-brand/10' : 'border-line bg-sidebar/30 hover:bg-hover/50',
                )}
              >
                <div className="flex items-center gap-2 text-[13px] font-medium text-ink">
                  <item.icon className="h-4 w-4 text-cyan-300" /> {item.label}
                </div>
                <div className="mt-0.5 text-[11.5px] text-muted">{item.desc}</div>
              </button>
            ))}
          </div>
          <div>
            <Label htmlFor="privacy-note">
              {requestType === 'CORRECT' ? '需要更正的内容说明' : requestType === 'DELETE' ? '需要删除的数据范围说明（可选）' : '注销原因或确认信息'}
            </Label>
            <textarea
              id="privacy-note"
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={1000}
              placeholder={requestType === 'CORRECT' ? '例如：姓名应为「陈知行」，当前显示为「陈知」' : '请填写相关说明，便于平台核实处理'}
              className="mt-1.5 w-full rounded-control border border-line bg-card px-3 py-2 text-[13px] leading-relaxed text-ink outline-none placeholder:text-slate-600 focus:border-brand"
            />
          </div>
          {requestType === 'DELETE_ACCOUNT' ? (
            <div className="flex items-start gap-2 rounded-control border border-amber-500/25 bg-amber-500/5 px-3 py-2 text-[12px] leading-relaxed text-amber-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              账号注销后不可登录、不可恢复；团队资产归属保持不变。如您是团队唯一所有者，建议先移交团队所有权。
            </div>
          ) : null}
          <Button type="submit" disabled={submitting}>
            {submitting ? <Loader2 className="animate-spin" /> : <Database />} {submitting ? '提交中…' : '提交数据请求'}
          </Button>
        </form>
      </div>

      <div className="rounded-card border border-line bg-card">
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <div className="flex items-center gap-2 text-[14px] font-medium text-ink">
            <Lock className="h-4 w-4 text-cyan-300" /> 我的数据请求记录
          </div>
          <Button variant="ghost" size="sm" onClick={() => void load()}>
            <RefreshCw /> 刷新
          </Button>
        </div>
        {loading ? (
          <div className="p-5 text-[12.5px] text-muted">加载中…</div>
        ) : requests.length === 0 ? (
          <div className="p-5 text-[12.5px] text-muted">暂无数据请求记录。</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-[12.5px]">
              <thead className="bg-sidebar/40 text-[11.5px] text-muted">
                <tr>
                  <th className="px-4 py-2.5 font-medium">请求编号</th>
                  <th className="px-4 py-2.5 font-medium">类型</th>
                  <th className="px-4 py-2.5 font-medium">状态</th>
                  <th className="px-4 py-2.5 font-medium">说明</th>
                  <th className="px-4 py-2.5 font-medium">提交时间</th>
                  <th className="px-4 py-2.5 font-medium">处理完成时间</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((request) => (
                  <tr key={request.id} className="border-t border-line">
                    <td className="px-4 py-3 font-mono text-[12px] text-ink">{request.requestNo}</td>
                    <td className="px-4 py-3">{TYPE_LABELS[request.type] || request.type}</td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          'rounded-full border px-2 py-0.5 text-[11px]',
                          request.status === 'COMPLETED'
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                            : request.status === 'REJECTED'
                              ? 'border-red-500/30 bg-red-500/10 text-red-200'
                              : 'border-amber-500/30 bg-amber-500/10 text-amber-200',
                        )}
                      >
                        {STATUS_LABELS[request.status] || request.status}
                      </span>
                    </td>
                    <td className="max-w-[260px] px-4 py-3 text-muted">{request.note || '-'}</td>
                    <td className="px-4 py-3 text-muted">{new Date(request.createdAt).toLocaleString('zh-CN', { hour12: false })}</td>
                    <td className="px-4 py-3 text-muted">{request.handledAt ? new Date(request.handledAt).toLocaleString('zh-CN', { hour12: false }) : '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="rounded-card border border-line bg-card p-5">
        <div className="flex items-center gap-2 text-[14px] font-medium text-ink">
          <ShieldCheck className="h-4 w-4 text-cyan-300" /> 法务文档
        </div>
        <div className="mt-3 flex flex-wrap gap-2 text-[12.5px]">
          {[
            { slug: 'terms', label: '服务条款' },
            { slug: 'privacy', label: '隐私政策' },
            { slug: 'dpa', label: '数据处理协议（DPA）' },
            { slug: 'cookies', label: 'Cookie 政策' },
            { slug: 'refund', label: '退款与订阅政策' },
          ].map((doc) => (
            <Link
              key={doc.slug}
              href={`/legal/${doc.slug}`}
              target="_blank"
              className="rounded-control border border-line bg-sidebar/40 px-3 py-1.5 text-slate-300 transition-colors hover:border-brand hover:text-ink"
            >
              {doc.label}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
