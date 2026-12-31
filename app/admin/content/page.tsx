'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Activity, CheckCircle2, FileText, Loader2, Plus, RefreshCw, ShieldAlert, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { AdminEmpty, AdminError, AdminHeader, AdminLoading, Pill, SELECT_CLASS, TABLE_CLASS, TD_CLASS, TH_CLASS, THEAD_CLASS, TEXTAREA_CLASS } from '@/components/domain/admin-ui';
import { INCIDENT_IMPACT_LABELS, INCIDENT_STATUS_LABELS } from '@/lib/incidents';
import { DATA_REQUEST_STATUS_LABELS, DATA_REQUEST_TYPE_LABELS } from '@/lib/privacy/data-request';

interface LegalDoc {
  id: string;
  slug: string;
  title: string;
  version: string;
  effectiveAt: string | null;
  contentMd: string;
  published: boolean;
  updatedBy: string | null;
  updatedAt: string;
}

interface Incident {
  id: string;
  title: string;
  status: string;
  statusLabel: string;
  impact: string;
  impactLabel: string;
  components: string[];
  body: string;
  startedAt: string;
  resolvedAt: string | null;
  published: boolean;
  createdBy: string | null;
  updatedAt: string;
}

interface DataRequest {
  id: string;
  requestNo: string;
  type: string;
  typeLabel: string;
  status: string;
  statusLabel: string;
  note: string | null;
  result: Record<string, unknown> | null;
  handledBy: string | null;
  handledAt: string | null;
  createdAt: string;
  user?: { id: string; name: string; email: string; isActive: boolean };
}

const DOC_SLUGS = [
  { slug: 'terms', label: '服务条款' },
  { slug: 'privacy', label: '隐私政策' },
  { slug: 'dpa', label: '数据处理协议（DPA）' },
  { slug: 'cookies', label: 'Cookie 政策' },
  { slug: 'refund', label: '退款与订阅政策' },
];

function fmt(value?: string | null) {
  if (!value) return '-';
  return new Date(value).toLocaleString('zh-CN', { hour12: false });
}

function toIsoOrUndefined(localValue: string) {
  if (!localValue) return undefined;
  const date = new Date(localValue);
  if (Number.isNaN(date.getTime())) return undefined;
  return date.toISOString();
}

export default function AdminContentPage() {
  const [tab, setTab] = useState<'legal' | 'incidents' | 'requests'>('legal');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [docs, setDocs] = useState<LegalDoc[]>([]);
  const [docForm, setDocForm] = useState({ slug: 'terms', title: '', version: '1.0', effectiveAt: '', contentMd: '', published: true });
  const [docEditing, setDocEditing] = useState(false);

  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [incidentForm, setIncidentForm] = useState({ title: '', status: 'INVESTIGATING', impact: 'MINOR', components: '', body: '', published: true });
  const [incidentEditingId, setIncidentEditingId] = useState<string | null>(null);

  const [requests, setRequests] = useState<DataRequest[]>([]);
  const [reqStatus, setReqStatus] = useState('');
  const [reqType, setReqType] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (tab === 'legal') {
        const response = await fetch('/api/admin/legal', { cache: 'no-store' });
        const payload = (await response.json()) as { data?: LegalDoc[]; error?: { message?: string } };
        if (!response.ok) return setError(payload.error?.message || '加载法务文档失败');
        setDocs(payload.data || []);
      } else if (tab === 'incidents') {
        const response = await fetch('/api/admin/incidents', { cache: 'no-store' });
        const payload = (await response.json()) as { data?: Incident[]; error?: { message?: string } };
        if (!response.ok) return setError(payload.error?.message || '加载服务事件失败');
        setIncidents(payload.data || []);
      } else {
        const params = new URLSearchParams({ pageSize: '50' });
        if (reqStatus) params.set('status', reqStatus);
        if (reqType) params.set('type', reqType);
        const response = await fetch(`/api/admin/data-requests?${params.toString()}`, { cache: 'no-store' });
        const payload = (await response.json()) as { data?: DataRequest[]; error?: { message?: string } };
        if (!response.ok) return setError(payload.error?.message || '加载数据请求失败');
        setRequests(payload.data || []);
      }
    } catch {
      setError('加载内容数据失败，请检查网络');
    } finally {
      setLoading(false);
    }
  }, [tab, reqStatus, reqType]);

  useEffect(() => {
    void load();
  }, [load]);

  function editDoc(doc: LegalDoc) {
    setDocEditing(true);
    setDocForm({
      slug: doc.slug,
      title: doc.title,
      version: doc.version,
      effectiveAt: doc.effectiveAt ? doc.effectiveAt.slice(0, 16) : '',
      contentMd: doc.contentMd,
      published: doc.published,
    });
  }

  async function saveDoc(event: React.FormEvent) {
    event.preventDefault();
    if (!/^[a-z][a-z0-9-]{1,39}$/.test(docForm.slug.trim())) return toast.error('标识需为小写字母、数字或连字符，且以字母开头');
    if (docForm.title.trim().length < 2) return toast.error('标题至少 2 个字符');
    if (docForm.contentMd.trim().length < 20) return toast.error('正文至少 20 个字符');
    setBusy('doc');
    try {
      const response = await fetch('/api/admin/legal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: docForm.slug.trim().toLowerCase(),
          title: docForm.title.trim(),
          version: docForm.version.trim() || '1.0',
          effectiveAt: toIsoOrUndefined(docForm.effectiveAt),
          contentMd: docForm.contentMd,
          published: docForm.published,
        }),
      });
      const payload = (await response.json()) as { error?: { message?: string; details?: Array<{ message: string }> } };
      if (!response.ok) {
        toast.error(payload.error?.details?.[0]?.message || payload.error?.message || '保存法务文档失败');
        return;
      }
      toast.success('法务文档已保存并即时生效');
      setDocEditing(false);
      await load();
    } catch {
      toast.error('保存失败，请稍后重试');
    } finally {
      setBusy(null);
    }
  }

  function editIncident(incident: Incident) {
    setIncidentEditingId(incident.id);
    setIncidentForm({
      title: incident.title,
      status: incident.status,
      impact: incident.impact,
      components: incident.components.join(', '),
      body: incident.body,
      published: incident.published,
    });
  }

  async function saveIncident(event: React.FormEvent) {
    event.preventDefault();
    if (incidentForm.title.trim().length < 4) return toast.error('标题至少 4 个字符');
    if (incidentForm.body.trim().length < 10) return toast.error('说明至少 10 个字符');
    setBusy('incident');
    try {
      const components = incidentForm.components
        .split(/[,，\n]/)
        .map((item) => item.trim())
        .filter(Boolean);
      const response = await fetch(incidentEditingId ? `/api/admin/incidents/${incidentEditingId}` : '/api/admin/incidents', {
        method: incidentEditingId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: incidentForm.title.trim(),
          status: incidentForm.status,
          impact: incidentForm.impact,
          components,
          body: incidentForm.body,
          published: incidentForm.published,
        }),
      });
      const payload = (await response.json()) as { error?: { message?: string; details?: Array<{ message: string }> } };
      if (!response.ok) {
        toast.error(payload.error?.details?.[0]?.message || payload.error?.message || '保存事件失败');
        return;
      }
      toast.success(incidentEditingId ? '服务事件已更新，状态页即时生效' : '服务事件已发布到状态页');
      setIncidentEditingId(null);
      setIncidentForm({ title: '', status: 'INVESTIGATING', impact: 'MINOR', components: '', body: '', published: true });
      await load();
    } catch {
      toast.error('保存失败，请稍后重试');
    } finally {
      setBusy(null);
    }
  }

  async function patchIncidentStatus(incident: Incident, status: string) {
    setBusy(`incident-status:${incident.id}`);
    try {
      const response = await fetch(`/api/admin/incidents/${incident.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const payload = (await response.json()) as { error?: { message?: string } };
      if (!response.ok) {
        toast.error(payload.error?.message || '更新事件状态失败');
        return;
      }
      toast.success(`事件状态已更新为「${INCIDENT_STATUS_LABELS[status]}」`);
      await load();
    } catch {
      toast.error('更新失败，请稍后重试');
    } finally {
      setBusy(null);
    }
  }

  async function deleteIncident(incident: Incident) {
    if (!window.confirm(`确定删除服务事件「${incident.title}」吗？`)) return;
    setBusy(`incident-del:${incident.id}`);
    try {
      const response = await fetch(`/api/admin/incidents/${incident.id}`, { method: 'DELETE' });
      const payload = (await response.json()) as { error?: { message?: string } };
      if (!response.ok) {
        toast.error(payload.error?.message || '删除事件失败');
        return;
      }
      toast.success('服务事件已删除');
      await load();
    } catch {
      toast.error('删除失败，请稍后重试');
    } finally {
      setBusy(null);
    }
  }

  async function requestAction(request: DataRequest, action: 'start' | 'complete' | 'reject') {
    let note = '';
    if (action === 'start') {
      if (!window.confirm(`开始处理数据请求 ${request.requestNo}（${request.typeLabel}）吗？将邮件通知用户`)) return;
    } else if (action === 'reject') {
      const input = window.prompt('请输入驳回原因（必填）', '');
      if (!input || input.trim().length < 2) {
        toast.error('请填写驳回原因');
        return;
      }
      note = input.trim();
    } else {
      const warn =
        request.type === 'DELETE' || request.type === 'DELETE_ACCOUNT'
          ? `此操作将把用户 ${request.user?.email || ''} 的账号匿名化、停用登录并撤销全部未使用令牌，且不可恢复。确定完成该${request.typeLabel}请求吗？`
          : `确定完成数据请求 ${request.requestNo}（${request.typeLabel}）并通知用户吗？`;
      if (!window.confirm(warn)) return;
      const input = window.prompt('处理结果说明（将邮件通知用户，可留空使用默认文案）', '');
      if (input === null) return;
      note = input.trim();
    }
    setBusy(`req:${request.id}`);
    try {
      const response = await fetch(`/api/admin/data-requests/${request.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...(note ? { note } : {}) }),
      });
      const payload = (await response.json()) as { error?: { message?: string } };
      if (!response.ok) {
        toast.error(payload.error?.message || '处理数据请求失败');
        return;
      }
      toast.success(action === 'start' ? '已开始处理并通知用户' : action === 'reject' ? '已驳回并通知用户' : '数据请求已完成并通知用户');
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
        title="法务与内容"
        description="管理站点法务文档（条款/隐私/DPA/Cookie/退款）、服务状态事件公告，以及用户的个人数据请求（更正/删除/账号注销）。"
        actions={
          <Button variant="outline" size="sm" onClick={() => void load()}>
            <RefreshCw /> 刷新
          </Button>
        }
      />

      <div className="inline-flex rounded-control border border-line bg-card p-0.5">
        {(
          [
            { key: 'legal', label: '法务文档', icon: FileText },
            { key: 'incidents', label: '服务事件', icon: Activity },
            { key: 'requests', label: '数据请求', icon: ShieldAlert },
          ] as const
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={tab === item.key ? 'inline-flex items-center gap-1.5 rounded-[6px] bg-brand/20 px-3 py-1.5 text-[12px] text-blue-100' : 'inline-flex items-center gap-1.5 rounded-[6px] px-3 py-1.5 text-[12px] text-muted hover:text-ink'}
          >
            <item.icon className="h-3.5 w-3.5" /> {item.label}
          </button>
        ))}
      </div>

      {error ? <AdminError message={error} onRetry={() => void load()} /> : null}

      {tab === 'legal' ? (
        <div className="space-y-4">
          <form onSubmit={saveDoc} className="rounded-card border border-line bg-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[14px] font-medium text-ink">{docEditing ? `编辑法务文档：${docForm.slug}` : '新增 / 覆盖法务文档'}</div>
              <div className="flex flex-wrap gap-1.5">
                {DOC_SLUGS.map((item) => (
                  <button
                    key={item.slug}
                    type="button"
                    onClick={() => {
                      const existing = docs.find((doc) => doc.slug === item.slug);
                      if (existing) {
                        editDoc(existing);
                      } else {
                        setDocEditing(true);
                        setDocForm({ slug: item.slug, title: item.label, version: '1.0', effectiveAt: '', contentMd: '', published: true });
                      }
                    }}
                    className="rounded-control border border-line px-2 py-1 text-[11.5px] text-muted hover:border-brand hover:text-ink"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-4 grid gap-4 md:grid-cols-4">
              <div>
                <Label htmlFor="doc-slug">文档标识（slug）</Label>
                <Input id="doc-slug" value={docForm.slug} onChange={(e) => setDocForm((prev) => ({ ...prev, slug: e.target.value.toLowerCase() }))} placeholder="terms" />
              </div>
              <div>
                <Label htmlFor="doc-title">标题</Label>
                <Input id="doc-title" value={docForm.title} onChange={(e) => setDocForm((prev) => ({ ...prev, title: e.target.value }))} placeholder="服务条款" />
              </div>
              <div>
                <Label htmlFor="doc-version">版本号</Label>
                <Input id="doc-version" value={docForm.version} onChange={(e) => setDocForm((prev) => ({ ...prev, version: e.target.value }))} placeholder="1.0" />
              </div>
              <div>
                <Label htmlFor="doc-effective">生效时间</Label>
                <Input id="doc-effective" type="datetime-local" value={docForm.effectiveAt} onChange={(e) => setDocForm((prev) => ({ ...prev, effectiveAt: e.target.value }))} />
              </div>
              <div className="md:col-span-4">
                <Label htmlFor="doc-content">正文（Markdown，至少 20 个字符）</Label>
                <textarea id="doc-content" rows={12} value={docForm.contentMd} onChange={(e) => setDocForm((prev) => ({ ...prev, contentMd: e.target.value }))} className={TEXTAREA_CLASS + ' mt-1.5 font-mono text-[12px]'} placeholder="# 服务条款&#10;&#10;请填写完整条款正文，支持 Markdown 标题、列表、表格等语法。" />
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-[12.5px] text-slate-300">
                <input type="checkbox" checked={docForm.published} onChange={(e) => setDocForm((prev) => ({ ...prev, published: e.target.checked }))} className="h-4 w-4 rounded border-line bg-card" />
                对外发布（勾选后 /legal/{docForm.slug || 'slug'} 展示此版本）
              </label>
              <div className="flex gap-2">
                {docEditing ? (
                  <Button type="button" variant="ghost" onClick={() => setDocEditing(false)}>
                    取消编辑
                  </Button>
                ) : null}
                <Button type="submit" disabled={busy === 'doc'}>
                  {busy === 'doc' ? <Loader2 className="animate-spin" /> : null} 保存法务文档
                </Button>
              </div>
            </div>
          </form>

          <div className="rounded-card border border-line bg-card">
            {loading ? (
              <AdminLoading />
            ) : docs.length === 0 ? (
              <AdminEmpty>暂无已保存的法务文档。未保存时，/legal/{'{slug}'} 页面将展示内置默认法务文本。</AdminEmpty>
            ) : (
              <div className="overflow-x-auto">
                <table className={TABLE_CLASS}>
                  <thead className={THEAD_CLASS}>
                    <tr>
                      <th className={TH_CLASS}>标识 / 标题</th>
                      <th className={TH_CLASS}>版本</th>
                      <th className={TH_CLASS}>生效时间</th>
                      <th className={TH_CLASS}>状态</th>
                      <th className={TH_CLASS}>最近更新</th>
                      <th className={TH_CLASS}>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {docs.map((doc) => (
                      <tr key={doc.id} className="border-t border-line">
                        <td className={TD_CLASS}>
                          <div className="text-[13px] font-medium text-ink">{doc.title}</div>
                          <div className="mt-0.5 font-mono text-[11.5px] text-muted">/legal/{doc.slug}</div>
                        </td>
                        <td className={TD_CLASS}>{doc.version}</td>
                        <td className={TD_CLASS + ' text-muted'}>{fmt(doc.effectiveAt)}</td>
                        <td className={TD_CLASS}>
                          <Pill tone={doc.published ? 'green' : 'muted'}>{doc.published ? '已发布' : '草稿'}</Pill>
                        </td>
                        <td className={TD_CLASS + ' text-muted'}>
                          {fmt(doc.updatedAt)}
                          {doc.updatedBy ? <div className="text-[11px]">{doc.updatedBy}</div> : null}
                        </td>
                        <td className={TD_CLASS}>
                          <Button size="sm" variant="secondary" onClick={() => editDoc(doc)}>
                            编辑
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {tab === 'incidents' ? (
        <div className="space-y-4">
          <form onSubmit={saveIncident} className="rounded-card border border-line bg-card p-5">
            <div className="text-[14px] font-medium text-ink">{incidentEditingId ? '编辑服务事件' : '发布服务事件'}</div>
            <div className="mt-4 grid gap-4 md:grid-cols-4">
              <div className="md:col-span-2">
                <Label htmlFor="incident-title">标题</Label>
                <Input id="incident-title" value={incidentForm.title} onChange={(e) => setIncidentForm((prev) => ({ ...prev, title: e.target.value }))} placeholder="例如：API 执行队列延迟升高" />
              </div>
              <div>
                <Label htmlFor="incident-status">状态</Label>
                <select id="incident-status" value={incidentForm.status} onChange={(e) => setIncidentForm((prev) => ({ ...prev, status: e.target.value }))} className={SELECT_CLASS + ' w-full'}>
                  {Object.entries(INCIDENT_STATUS_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label htmlFor="incident-impact">影响级别</Label>
                <select id="incident-impact" value={incidentForm.impact} onChange={(e) => setIncidentForm((prev) => ({ ...prev, impact: e.target.value }))} className={SELECT_CLASS + ' w-full'}>
                  {Object.entries(INCIDENT_IMPACT_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-4">
                <Label htmlFor="incident-components">受影响组件（逗号分隔，例如 Web 控制台, 任务执行, API 接口）</Label>
                <Input id="incident-components" value={incidentForm.components} onChange={(e) => setIncidentForm((prev) => ({ ...prev, components: e.target.value }))} placeholder="Web 控制台, 任务执行" />
              </div>
              <div className="md:col-span-4">
                <Label htmlFor="incident-body">事件说明（至少 10 个字符）</Label>
                <textarea id="incident-body" rows={4} value={incidentForm.body} onChange={(e) => setIncidentForm((prev) => ({ ...prev, body: e.target.value }))} className={TEXTAREA_CLASS + ' mt-1.5'} placeholder="说明影响范围、当前进展与缓解措施。" />
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-[12.5px] text-slate-300">
                <input type="checkbox" checked={incidentForm.published} onChange={(e) => setIncidentForm((prev) => ({ ...prev, published: e.target.checked }))} className="h-4 w-4 rounded border-line bg-card" />
                在状态页公开展示
              </label>
              <div className="flex gap-2">
                {incidentEditingId ? (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      setIncidentEditingId(null);
                      setIncidentForm({ title: '', status: 'INVESTIGATING', impact: 'MINOR', components: '', body: '', published: true });
                    }}
                  >
                    取消编辑
                  </Button>
                ) : null}
                <Button type="submit" disabled={busy === 'incident'}>
                  {busy === 'incident' ? <Loader2 className="animate-spin" /> : <Plus />} {incidentEditingId ? '保存事件' : '发布事件'}
                </Button>
              </div>
            </div>
          </form>

          <div className="rounded-card border border-line bg-card">
            {loading ? (
              <AdminLoading />
            ) : incidents.length === 0 ? (
              <AdminEmpty>暂无服务事件记录</AdminEmpty>
            ) : (
              <div className="overflow-x-auto">
                <table className={TABLE_CLASS}>
                  <thead className={THEAD_CLASS}>
                    <tr>
                      <th className={TH_CLASS}>事件</th>
                      <th className={TH_CLASS}>状态 / 影响</th>
                      <th className={TH_CLASS}>组件</th>
                      <th className={TH_CLASS}>时间</th>
                      <th className={TH_CLASS}>发布</th>
                      <th className={TH_CLASS}>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {incidents.map((incident) => (
                      <tr key={incident.id} className="border-t border-line align-top">
                        <td className={TD_CLASS}>
                          <div className="text-[13px] font-medium text-ink">{incident.title}</div>
                          <div className="mt-0.5 max-w-[280px] whitespace-pre-line text-[11.5px] leading-relaxed text-muted">{incident.body}</div>
                        </td>
                        <td className={TD_CLASS}>
                          <Pill tone={incident.status === 'RESOLVED' ? 'green' : incident.status === 'MONITORING' ? 'blue' : 'amber'}>{incident.statusLabel}</Pill>
                          <div className="mt-1 text-[11.5px] text-muted">影响：{incident.impactLabel}</div>
                          <select
                            value={incident.status}
                            disabled={busy !== null}
                            onChange={(e) => void patchIncidentStatus(incident, e.target.value)}
                            className={SELECT_CLASS + ' mt-1.5 h-7 text-[11.5px]'}
                          >
                            {Object.entries(INCIDENT_STATUS_LABELS).map(([value, label]) => (
                              <option key={value} value={value}>
                                更新为：{label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className={TD_CLASS}>
                          <div className="flex flex-wrap gap-1">
                            {incident.components.length === 0 ? <span className="text-[11.5px] text-muted">-</span> : incident.components.map((comp) => <Pill key={comp} tone="muted">{comp}</Pill>)}
                          </div>
                        </td>
                        <td className={TD_CLASS + ' text-[11.5px] text-muted'}>
                          <div>开始 {fmt(incident.startedAt)}</div>
                          {incident.resolvedAt ? <div>恢复 {fmt(incident.resolvedAt)}</div> : null}
                        </td>
                        <td className={TD_CLASS}>
                          <Pill tone={incident.published ? 'green' : 'muted'}>{incident.published ? '公开' : '隐藏'}</Pill>
                        </td>
                        <td className={TD_CLASS}>
                          <div className="flex gap-1.5">
                            <Button size="sm" variant="secondary" onClick={() => editIncident(incident)}>
                              编辑
                            </Button>
                            <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => void deleteIncident(incident)}>
                              {busy === `incident-del:${incident.id}` ? <Loader2 className="animate-spin" /> : <Trash2 />}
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
      ) : null}

      {tab === 'requests' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <select value={reqStatus} onChange={(e) => setReqStatus(e.target.value)} className={SELECT_CLASS + ' h-8 text-[12px]'}>
              <option value="">全部状态</option>
              {Object.entries(DATA_REQUEST_STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <select value={reqType} onChange={(e) => setReqType(e.target.value)} className={SELECT_CLASS + ' h-8 text-[12px]'}>
              <option value="">全部类型</option>
              {Object.entries(DATA_REQUEST_TYPE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="rounded-card border border-line bg-card">
            {loading ? (
              <AdminLoading />
            ) : requests.length === 0 ? (
              <AdminEmpty>暂无数据处理请求</AdminEmpty>
            ) : (
              <div className="overflow-x-auto">
                <table className={TABLE_CLASS}>
                  <thead className={THEAD_CLASS}>
                    <tr>
                      <th className={TH_CLASS}>请求编号 / 时间</th>
                      <th className={TH_CLASS}>用户</th>
                      <th className={TH_CLASS}>类型与说明</th>
                      <th className={TH_CLASS}>状态</th>
                      <th className={TH_CLASS}>处理信息</th>
                      <th className={TH_CLASS}>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {requests.map((request) => (
                      <tr key={request.id} className="border-t border-line align-top">
                        <td className={TD_CLASS}>
                          <div className="font-mono text-[12px] text-ink">{request.requestNo}</div>
                          <div className="mt-0.5 text-[11px] text-muted">{fmt(request.createdAt)}</div>
                        </td>
                        <td className={TD_CLASS}>
                          <div className="text-[12.5px] text-slate-200">{request.user?.name || '-'}</div>
                          <div className="mt-0.5 text-[11px] text-muted">{request.user?.email || '-'}</div>
                          {request.user && !request.user.isActive ? <Pill tone="muted">已停用</Pill> : null}
                        </td>
                        <td className={TD_CLASS}>
                          <Pill tone={request.type === 'DELETE_ACCOUNT' || request.type === 'DELETE' ? 'amber' : 'blue'}>{request.typeLabel}</Pill>
                          {request.note ? <div className="mt-1 max-w-[240px] whitespace-pre-line break-words text-[11.5px] text-muted">{request.note}</div> : null}
                        </td>
                        <td className={TD_CLASS}>
                          <Pill tone={request.status === 'COMPLETED' ? 'green' : request.status === 'REJECTED' ? 'red' : request.status === 'PROCESSING' ? 'blue' : 'amber'}>
                            {request.statusLabel}
                          </Pill>
                        </td>
                        <td className={TD_CLASS + ' text-[11.5px] text-muted'}>
                          {request.handledBy ? <div>处理人：{request.handledBy}</div> : null}
                          {request.handledAt ? <div>处理于 {fmt(request.handledAt)}</div> : null}
                          {request.result && typeof request.result === 'object' ? (
                            <div className="mt-1 max-w-[200px] break-words">
                              {typeof request.result.note === 'string' ? request.result.note : null}
                              {request.result.anonymized ? <Pill tone="amber">已匿名化</Pill> : null}
                            </div>
                          ) : null}
                        </td>
                        <td className={TD_CLASS}>
                          <div className="flex flex-wrap gap-1.5">
                            {request.status === 'PENDING' ? (
                              <Button size="sm" variant="secondary" disabled={busy !== null} onClick={() => void requestAction(request, 'start')}>
                                {busy === `req:${request.id}` ? <Loader2 className="animate-spin" /> : null} 开始处理
                              </Button>
                            ) : null}
                            {request.status === 'PENDING' || request.status === 'PROCESSING' ? (
                              <>
                                <Button size="sm" disabled={busy !== null} onClick={() => void requestAction(request, 'complete')}>
                                  <CheckCircle2 /> 完成处理
                                </Button>
                                <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => void requestAction(request, 'reject')}>
                                  驳回
                                </Button>
                              </>
                            ) : null}
                            {request.status === 'COMPLETED' || request.status === 'REJECTED' ? <span className="text-[11.5px] text-muted">已闭环</span> : null}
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
      ) : null}
    </div>
  );
}
