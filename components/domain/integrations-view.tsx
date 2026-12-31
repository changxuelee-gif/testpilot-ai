'use client';

import * as React from 'react';
import { toast } from 'sonner';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Code2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  Send,
  Settings2,
  ShieldCheck,
  Terminal,
  Trash2,
  Webhook,
  XCircle,
} from 'lucide-react';
import { apiGet, apiSend, errorMessage, type ListResponse } from '@/lib/client';
import {
  INTEGRATION_LABELS,
  INTEGRATION_TYPES,
  NOTIFICATION_EVENT_LABELS,
  NOTIFICATION_EVENTS,
} from '@/lib/constants';
import { formatDateTime, formatRelative } from '@/lib/format';
import { cn } from '@/lib/utils';
import { CopyButton } from '@/components/domain/copy-button';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input, Label, Select } from '@/components/ui/input';
import { EmptyState, Skeleton } from '@/components/ui/states';

interface IntegrationRow {
  id: string;
  projectId: string;
  type: string;
  typeLabel: string;
  name: string;
  enabled: boolean;
  config: Record<string, unknown>;
  hasSecret: boolean;
  lastStatus: string | null;
  lastMessage: string | null;
  lastUsedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface ProjectOption {
  id: string;
  name: string;
  key: string;
}

interface AppOption {
  id: string;
  projectId: string;
  name: string;
  platform: string;
}

const NOTIFICATION_TYPES: string[] = ['WEBHOOK', 'LARK', 'DINGTALK', 'WECOM', 'SLACK'];
const DEFECT_TYPES: string[] = ['JIRA', 'LINEAR', 'WEBHOOK'];

function isNotificationType(type: string) {
  return NOTIFICATION_TYPES.includes(type);
}

function integrationSummary(row: IntegrationRow): string {
  const config = row.config;
  if (isNotificationType(row.type)) {
    const events = Array.isArray(config.events) ? (config.events as string[]) : [];
    const url = typeof config.url === 'string' ? config.url : '';
    return `${url}${events.length ? ` · 事件 ${events.length} 个` : ' · 未选择事件'}`;
  }
  if (row.type === 'JIRA') {
    return `${String(config.baseUrl || '')} · 项目 ${String(config.projectKey || '')} · 账号 ${String(config.email || '')}`;
  }
  if (row.type === 'LINEAR') {
    return `Team ${String(config.teamId || '')}${config.url ? ` · ${String(config.url)}` : ' · 默认 Linear API'}`;
  }
  return row.typeLabel;
}

function IntegrationDialog({
  open,
  onOpenChange,
  projectId,
  projectName,
  editing,
  initialType,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  projectName: string;
  editing: IntegrationRow | null;
  initialType: string;
  onSaved: () => Promise<void> | void;
}) {
  const [type, setType] = React.useState(initialType);
  const [name, setName] = React.useState('');
  const [url, setUrl] = React.useState('');
  const [events, setEvents] = React.useState<string[]>(['task.completed', 'task.failed', 'report.ready', 'defect.created']);
  const [secret, setSecret] = React.useState('');
  const [allowLocal, setAllowLocal] = React.useState(false);
  const [syncDefects, setSyncDefects] = React.useState(true);
  const [baseUrl, setBaseUrl] = React.useState('');
  const [projectKey, setProjectKey] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [apiToken, setApiToken] = React.useState('');
  const [issueType, setIssueType] = React.useState('Bug');
  const [teamId, setTeamId] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [showSecret, setShowSecret] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setFormError(null);
    setSecret('');
    setApiToken('');
    setShowSecret(false);
    if (editing) {
      const config = editing.config;
      setType(editing.type);
      setName(editing.name);
      setUrl(typeof config.url === 'string' ? config.url : '');
      setEvents(Array.isArray(config.events) ? (config.events as string[]) : []);
      setAllowLocal(config.allowLocal === true);
      setSyncDefects(config.syncDefects !== false);
      setBaseUrl(typeof config.baseUrl === 'string' ? config.baseUrl : '');
      setProjectKey(typeof config.projectKey === 'string' ? config.projectKey : '');
      setEmail(typeof config.email === 'string' ? config.email : '');
      setIssueType(typeof config.issueType === 'string' ? config.issueType : 'Bug');
      setTeamId(typeof config.teamId === 'string' ? config.teamId : '');
    } else {
      setType(initialType);
      setName(INTEGRATION_LABELS[initialType] || initialType);
      setUrl('');
      setEvents(['task.completed', 'task.failed', 'report.ready', 'defect.created']);
      setAllowLocal(false);
      setSyncDefects(true);
      setBaseUrl('');
      setProjectKey('');
      setEmail('');
      setIssueType('Bug');
      setTeamId('');
    }
  }, [open, editing, initialType]);

  function toggleEvent(eventKey: string) {
    setEvents((prev) => (prev.includes(eventKey) ? prev.filter((item) => item !== eventKey) : [...prev, eventKey]));
  }

  function buildConfig(): Record<string, unknown> {
    if (isNotificationType(type)) {
      return {
        url,
        allowLocal,
        events,
        ...(secret ? { secret } : {}),
        ...(type === 'WEBHOOK' ? { syncDefects } : {}),
      };
    }
    if (type === 'JIRA') {
      return {
        baseUrl,
        projectKey,
        email,
        issueType,
        allowLocal,
        ...(apiToken ? { apiToken } : {}),
      };
    }
    if (type === 'LINEAR') {
      return {
        teamId,
        allowLocal,
        ...(url ? { url } : {}),
        ...(apiToken ? { apiToken } : {}),
      };
    }
    return {};
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      const payload = { name: name.trim() || INTEGRATION_LABELS[type] || type, enabled: true, config: buildConfig() };
      if (editing) {
        await apiSend(`/api/integrations/${editing.id}`, 'PATCH', payload);
        toast.success('集成配置已更新');
      } else {
        await apiSend('/api/integrations', 'POST', { projectId, ...payload, type });
        toast.success('集成已创建', { description: '建议点击“测试连接”验证配置是否可用' });
      }
      await onSaved();
      onOpenChange(false);
    } catch (error) {
      const message = errorMessage(error, '保存集成配置失败');
      setFormError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  const secretMasked = editing ? String(editing.config.secretMasked || editing.config.apiTokenMasked || '') : '';

  return (
    <Dialog open={open} onOpenChange={(next) => (!saving ? onOpenChange(next) : undefined)}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editing ? '编辑集成配置' : '新增集成配置'}</DialogTitle>
          <DialogDescription>
            集成绑定到项目「{projectName}」。凭据在服务端加密保存，前端仅展示脱敏后的值。
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="integration-type">集成类型</Label>
              <Select
                id="integration-type"
                value={type}
                disabled={Boolean(editing)}
                onChange={(event) => {
                  const next = event.target.value;
                  setType(next);
                  if (!editing) setName(INTEGRATION_LABELS[next] || next);
                }}
              >
                {INTEGRATION_TYPES.map((item) => (
                  <option key={item} value={item}>
                    {INTEGRATION_LABELS[item] || item}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="integration-name">显示名称</Label>
              <Input id="integration-name" value={name} maxLength={80} onChange={(event) => setName(event.target.value)} placeholder="例如：测试群通知机器人" />
            </div>
          </div>

          {isNotificationType(type) ? (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="integration-url">Webhook 地址</Label>
                <Input
                  id="integration-url"
                  value={url}
                  onChange={(event) => setUrl(event.target.value)}
                  placeholder={
                    type === 'WEBHOOK'
                      ? 'https://your-domain.com/hooks/testpilot 或本地示例 /api/demo/webhook'
                      : '机器人 Webhook 地址（企业微信 / 钉钉 / 飞书 / Slack）'
                  }
                  required
                />
                <p className="text-[11.5px] text-muted">
                  仅允许 http/https 目标；本地或内网地址默认拦截，勾选下方“允许本地/内网目标”后才会发送。
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="integration-secret">签名密钥（可选）</Label>
                <Input
                  id="integration-secret"
                  type="password"
                  value={secret}
                  onChange={(event) => setSecret(event.target.value)}
                  placeholder={secretMasked ? `已保存 ${secretMasked}，留空保持不变` : '用于请求头签名的可选密钥'}
                  autoComplete="new-password"
                />
              </div>
              <div className="space-y-1.5">
                <Label>触发通知事件</Label>
                <div className="grid gap-2 sm:grid-cols-2">
                  {NOTIFICATION_EVENTS.map((eventKey) => (
                    <label
                      key={eventKey}
                      className="flex cursor-pointer items-center gap-2 rounded-control border border-line bg-sidebar/60 px-2.5 py-2 text-[12.5px] text-slate-200"
                    >
                      <input
                        type="checkbox"
                        className="h-3.5 w-3.5 accent-brand"
                        checked={events.includes(eventKey)}
                        onChange={() => toggleEvent(eventKey)}
                      />
                      <span>{NOTIFICATION_EVENT_LABELS[eventKey] || eventKey}</span>
                      <span className="ml-auto font-mono text-[10.5px] text-slate-500">{eventKey}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-muted">
                  <input type="checkbox" className="h-3.5 w-3.5 accent-brand" checked={allowLocal} onChange={(event) => setAllowLocal(event.target.checked)} />
                  允许本地/内网目标（仅用于本地演示或自建服务）
                </label>
                {type === 'WEBHOOK' ? (
                  <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-muted">
                    <input type="checkbox" className="h-3.5 w-3.5 accent-brand" checked={syncDefects} onChange={(event) => setSyncDefects(event.target.checked)} />
                    用于缺陷同步（返回外部单号）
                  </label>
                ) : null}
              </div>
            </>
          ) : null}

          {type === 'JIRA' ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="integration-jira-url">Jira 地址</Label>
                  <Input id="integration-jira-url" value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} placeholder="https://your-org.atlassian.net" required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="integration-jira-key">项目 Key</Label>
                  <Input id="integration-jira-key" value={projectKey} onChange={(event) => setProjectKey(event.target.value)} placeholder="例如 QA" required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="integration-jira-email">账号邮箱</Label>
                  <Input id="integration-jira-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="qa@your-org.com" required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="integration-jira-issue">工单类型</Label>
                  <Input id="integration-jira-issue" value={issueType} onChange={(event) => setIssueType(event.target.value)} placeholder="Bug" />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="integration-jira-token">API Token</Label>
                <Input
                  id="integration-jira-token"
                  type="password"
                  value={apiToken}
                  onChange={(event) => setApiToken(event.target.value)}
                  placeholder={secretMasked ? `已保存 ${secretMasked}，留空保持不变` : 'Jira API Token'}
                  autoComplete="new-password"
                  required={!editing}
                />
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-muted">
                <input type="checkbox" className="h-3.5 w-3.5 accent-brand" checked={allowLocal} onChange={(event) => setAllowLocal(event.target.checked)} />
                允许本地/内网 Jira 地址
              </label>
            </>
          ) : null}

          {type === 'LINEAR' ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="integration-linear-team">Linear Team ID</Label>
                  <Input id="integration-linear-team" value={teamId} onChange={(event) => setTeamId(event.target.value)} placeholder="Linear Team ID" required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="integration-linear-token">Linear API Key</Label>
                  <Input
                    id="integration-linear-token"
                    type="password"
                    value={apiToken}
                    onChange={(event) => setApiToken(event.target.value)}
                    placeholder={secretMasked ? `已保存 ${secretMasked}，留空保持不变` : 'lin_api_...'}
                    autoComplete="new-password"
                    required={!editing}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="integration-linear-url">自定义 API 地址（可选）</Label>
                <Input id="integration-linear-url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="留空使用 Linear 官方 GraphQL API；本地测试可填示例地址" />
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-muted">
                <input type="checkbox" className="h-3.5 w-3.5 accent-brand" checked={allowLocal} onChange={(event) => setAllowLocal(event.target.checked)} />
                允许本地/内网 Linear API 地址
              </label>
            </>
          ) : null}

          {formError ? (
            <p role="alert" className="rounded-control border border-danger/30 bg-danger/[0.08] px-3 py-2 text-[12.5px] text-red-300">
              {formError}
            </p>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={saving}>
              取消
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Settings2 className="h-4 w-4" />}
              {saving ? '保存中…' : editing ? '保存修改' : '创建集成'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CiPanel({
  project,
  apps,
  canManageToken,
}: {
  project: ProjectOption;
  apps: AppOption[];
  canManageToken: boolean;
}) {
  const [tokenInfo, setTokenInfo] = React.useState<{ token: string | null; prefix: string | null; appUrl: string; note: string } | null>(null);
  const [tokenLoading, setTokenLoading] = React.useState(true);
  const [tokenError, setTokenError] = React.useState<string | null>(null);
  const [rotating, setRotating] = React.useState(false);
  const [appId, setAppId] = React.useState(apps[0]?.id || '');
  const [origin, setOrigin] = React.useState('');
  const [tokenHidden, setTokenHidden] = React.useState(true);

  React.useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  React.useEffect(() => {
    setAppId(apps[0]?.id || '');
  }, [apps]);

  const loadToken = React.useCallback(async () => {
    if (!canManageToken) {
      setTokenLoading(false);
      setTokenError('当前角色无权查看项目 Token（仅 OWNER / ADMIN 可管理）');
      return;
    }
    setTokenLoading(true);
    setTokenError(null);
    try {
      const data = await apiGet<{ token: string | null; prefix: string | null; appUrl: string; note: string }>(
        `/api/projects/${project.id}/token`,
      );
      setTokenInfo(data);
    } catch (error) {
      setTokenError(errorMessage(error, '获取项目 Token 失败'));
    } finally {
      setTokenLoading(false);
    }
  }, [project.id, canManageToken]);

  React.useEffect(() => {
    loadToken();
  }, [loadToken]);

  async function rotateToken() {
    if (!window.confirm('确认轮换项目 Token？旧 Token 会立即失效，所有 CI 流水线需要更新密钥。')) return;
    setRotating(true);
    try {
      const data = await apiSend<{ token: string | null; prefix: string | null; appUrl: string; note: string }>(
        `/api/projects/${project.id}/token`,
        'POST',
      );
      setTokenInfo(data);
      setTokenHidden(false);
      toast.success('项目 Token 已轮换', { description: '旧 Token 已立即失效，请更新 CI 流水线密钥' });
    } catch (error) {
      toast.error(errorMessage(error, '轮换 Token 失败'));
    } finally {
      setRotating(false);
    }
  }

  const baseUrl = origin || (tokenInfo?.appUrl ?? '');
  const tokenValue = tokenInfo?.token || '<YOUR_PROJECT_TOKEN>';
  const selectedApp = apps.find((item) => item.id === appId) || null;

  const createPayload = JSON.stringify({
    applicationId: appId || '<YOUR_APPLICATION_ID>',
    types: ['FUNCTIONAL', 'UI', 'API', 'PERFORMANCE', 'SECURITY'],
    executionMode: 'HYBRID',
  });

  const curlSnippet = `# 1. 准备变量（TestPilot AI 项目「${project.name}」）
export TESTPILOT_URL="${baseUrl}"
export TESTPILOT_TOKEN="${tokenValue}"
export TESTPILOT_APP_ID="${appId || '<YOUR_APPLICATION_ID>'}"

# 2. 触发测试任务（REST API，使用项目 Token，不依赖浏览器 Cookie）
curl -sS -X POST "$TESTPILOT_URL/api/ci/tasks" \\
  -H "Authorization: Bearer $TESTPILOT_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '${createPayload}'

# 3. 轮询任务结果与质量门禁（返回 data.exitCode：0 通过 / 1 门禁失败 / 2 任务失败 / 3 超时）
curl -sS "$TESTPILOT_URL/api/ci/tasks/<TASK_ID>" \\
  -H "Authorization: Bearer $TESTPILOT_TOKEN"`;

  const nodeSnippet = `// ci-test.mjs — Node.js 18+，直接从 @/lib/ci.ts 对应接口触发并轮询
const base = process.env.TESTPILOT_URL || '${baseUrl}';
const token = process.env.TESTPILOT_TOKEN || '${tokenValue}';
const appId = process.env.TESTPILOT_APP_ID || '${appId || '<YOUR_APPLICATION_ID>'}';

const createRes = await fetch(\`\${base}/api/ci/tasks\`, {
  method: 'POST',
  headers: { Authorization: \`Bearer \${token}\`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ applicationId: appId, types: ['FUNCTIONAL', 'UI', 'API', 'PERFORMANCE', 'SECURITY'], executionMode: 'HYBRID' }),
});
const created = await createRes.json();
if (!createRes.ok) { console.error(created.error?.message || createRes.statusText); process.exit(2); }
const taskId = created.data.taskId;
console.log('已创建 CI 测试任务', taskId);

let result;
for (;;) {
  const res = await fetch(\`\${base}/api/ci/tasks/\${taskId}\`, { headers: { Authorization: \`Bearer \${token}\` } });
  const json = await res.json();
  if (!res.ok) { console.error(json.error?.message || res.statusText); process.exit(2); }
  result = json.data;
  console.log(\`\${result.status} \${result.progress}% \${result.description}\`);
  if (['COMPLETED', 'FAILED', 'CANCELLED'].includes(result.status)) break;
  await new Promise((resolve) => setTimeout(resolve, 3000));
}
if (result.report?.reportUrl) console.log('报告地址：', result.report.reportUrl);
process.exit(result.exitCode ?? 1);`;

  const singleCurl = `curl -sS "$TESTPILOT_URL/api/ci/tasks/<TASK_ID>" \\
  -H "Authorization: Bearer $TESTPILOT_TOKEN"
# 响应 data.status / data.progress / data.summary.gatePassed / data.exitCode / data.report.reportUrl`;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-1.5">
          <Terminal className="h-4 w-4 text-brand-cyan" /> CI/CD 接入
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted">
          <span>项目：</span>
          <span className="text-slate-200">{project.name}</span>
          <span className="font-mono text-[11.5px] text-brand-cyan">{project.key}</span>
          <span className="text-slate-600">·</span>
          <span>接口：</span>
          <code className="text-[11.5px] text-slate-300">POST {baseUrl}/api/ci/tasks</code>
          <code className="ml-2 text-[11.5px] text-slate-300">GET {baseUrl}/api/ci/tasks/&lt;taskId&gt;</code>
        </div>

        {tokenLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-8 w-full rounded-control" />
            <Skeleton className="h-24 w-full rounded-control" />
          </div>
        ) : tokenError ? (
          <div role="alert" className="flex items-start gap-2 rounded-control border border-amber-500/30 bg-amber-500/[0.08] px-3 py-2 text-[12.5px] text-amber-200">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <div>
              <p>{tokenError}</p>
              <p className="mt-1 text-[11.5px] text-amber-200/80">
                示例命令中的 Token 已替换为占位符 <code>&lt;YOUR_PROJECT_TOKEN&gt;</code>，请联系团队 OWNER/ADMIN 在集成中心获取或轮换 Token。
              </p>
            </div>
          </div>
        ) : (
          <>
            <div className="rounded-control border border-line bg-sidebar/60 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[12.5px] font-medium text-ink">
                  <KeyRound className="h-3.5 w-3.5 text-amber-300" /> 项目 Token
                  {tokenInfo?.prefix ? <span className="font-mono text-[11.5px] text-muted">{tokenInfo.prefix}</span> : null}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button size="sm" variant="ghost" onClick={() => setTokenHidden((prev) => !prev)}>
                    {tokenHidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    {tokenHidden ? '显示' : '隐藏'}
                  </Button>
                  <CopyButton text={tokenValue} label="复制 Token" variant="secondary" size="sm" />
                  <Button size="sm" variant="danger-outline" disabled={rotating} onClick={rotateToken}>
                    {rotating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />} 轮换
                  </Button>
                </div>
              </div>
              <div className="mt-2 flex items-center gap-2 rounded-control border border-line bg-canvas px-2.5 py-2 font-mono text-[12px] text-slate-200">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span className="min-w-0 flex-1 break-all">
                  {tokenInfo?.token ? (tokenHidden ? `${tokenInfo.prefix || 'tp_live'}••••••••••••••••••••••••` : tokenInfo.token) : '尚未生成 Token，点击“轮换”生成'}
                </span>
              </div>
              <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
                {tokenInfo?.note || 'CI Token 仅向 OWNER/ADMIN 展示，请妥善保管，切勿提交到代码仓库。'} Token 对应真实接口鉴权，不依赖浏览器会话。
              </p>
            </div>
          </>
        )}

        {apps.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            <Label htmlFor="ci-app-select" className="text-[12.5px]">
              示例应用
            </Label>
            <Select id="ci-app-select" value={appId} onChange={(event) => setAppId(event.target.value)} className="h-8 w-auto min-w-[220px] text-[12.5px]">
              {apps.map((app) => (
                <option key={app.id} value={app.id}>
                  {app.name}（{app.platform}）
                </option>
              ))}
            </Select>
            <span className="text-[11.5px] text-muted">
              示例命令已写入真实项目地址、应用 ID 与 Token 获取方式
              {selectedApp ? `（当前：${selectedApp.name}）` : ''}
            </span>
          </div>
        ) : (
          <p className="text-[12px] text-amber-300/90">该项目尚未配置应用，CI 命令中的 applicationId 需先创建应用后替换。</p>
        )}

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[12.5px] font-medium text-ink">
              <Code2 className="h-3.5 w-3.5 text-brand-cyan" /> 方式一：curl 触发 + 轮询
            </div>
            <CopyButton text={curlSnippet} label="复制 curl 示例" variant="secondary" size="sm" />
          </div>
          <pre className="max-h-72 overflow-auto rounded-control border border-line bg-canvas p-3 font-mono text-[11.5px] leading-relaxed text-slate-300">
            {curlSnippet}
          </pre>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[12.5px] font-medium text-ink">
              <Code2 className="h-3.5 w-3.5 text-brand-cyan" /> 方式二：Node.js 质量门禁脚本
            </div>
            <CopyButton text={nodeSnippet} label="复制 Node 示例" variant="secondary" size="sm" />
          </div>
          <pre className="max-h-80 overflow-auto rounded-control border border-line bg-canvas p-3 font-mono text-[11.5px] leading-relaxed text-slate-300">
            {nodeSnippet}
          </pre>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          <div className="rounded-control border border-line bg-sidebar/60 p-3">
            <div className="text-[12px] font-medium text-ink">结果查询接口</div>
            <pre className="mt-1.5 overflow-auto font-mono text-[11px] leading-relaxed text-slate-300">{singleCurl}</pre>
          </div>
          <div className="rounded-control border border-line bg-sidebar/60 p-3">
            <div className="text-[12px] font-medium text-ink">质量门禁退出码</div>
            <ul className="mt-1.5 space-y-1 text-[11.5px] text-muted">
              <li><code className="text-emerald-300">0</code> — 任务完成且达到项目质量阈值</li>
              <li><code className="text-amber-300">1</code> — 任务完成但门禁未通过，建议阻断发布</li>
              <li><code className="text-red-300">2</code> — 任务执行失败或被取消</li>
              <li><code className="text-slate-300">3</code> — 轮询超时（由流水线脚本自行控制）</li>
            </ul>
          </div>
        </div>
        <p className="text-[11.5px] leading-relaxed text-muted">
          说明：CI 触发接口为 <code>POST /api/ci/tasks</code>，结果查询为 <code>GET /api/ci/tasks/&lt;taskId&gt;</code>，响应外层为 <code>{'{ data: ... }'}</code>；报告页面地址由响应中的 <code>reportUrl</code> 提供。
        </p>
      </CardContent>
    </Card>
  );
}

export function IntegrationsView({
  projects,
  apps,
  canManageToken,
}: {
  projects: ProjectOption[];
  apps: AppOption[];
  canManageToken: boolean;
}) {
  const [projectId, setProjectId] = React.useState(projects[0]?.id || '');
  const [rows, setRows] = React.useState<IntegrationRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<IntegrationRow | null>(null);
  const [dialogType, setDialogType] = React.useState('WEBHOOK');
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const project = projects.find((item) => item.id === projectId) || projects[0] || null;
  const projectApps = apps.filter((app) => app.projectId === projectId);

  const loadRows = React.useCallback(async () => {
    if (!project) return;
    setLoading(true);
    setLoadError(null);
    try {
      const response = await apiGet<ListResponse<IntegrationRow>>(`/api/integrations?projectId=${project.id}`);
      setRows(response.data);
    } catch (error) {
      setLoadError(errorMessage(error, '加载集成配置失败'));
    } finally {
      setLoading(false);
    }
  }, [project]);

  React.useEffect(() => {
    loadRows();
  }, [loadRows]);

  function openCreate(type: string) {
    setEditing(null);
    setDialogType(type);
    setDialogOpen(true);
  }

  function openEdit(row: IntegrationRow) {
    setEditing(row);
    setDialogType(row.type);
    setDialogOpen(true);
  }

  async function handleTest(row: IntegrationRow) {
    setBusyId(row.id);
    try {
      const response = await apiSend<{
        result: { success: boolean; message: string; statusCode?: number | null };
        integration: { lastStatus: string | null; lastMessage: string | null; lastUsedAt: string | null };
      }>(`/api/integrations/${row.id}/test`, 'POST');
      setRows((prev) =>
        prev.map((item) =>
          item.id === row.id
            ? { ...item, lastStatus: response.integration.lastStatus, lastMessage: response.integration.lastMessage, lastUsedAt: response.integration.lastUsedAt }
            : item,
        ),
      );
      if (response.result.success) {
        toast.success('集成测试发送成功', { description: response.result.message || 'Webhook 已接收测试消息' });
      } else {
        toast.error('集成测试失败', { description: response.result.message || '请检查配置与目标可达性' });
      }
    } catch (error) {
      toast.error(errorMessage(error, '测试集成失败'));
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggle(row: IntegrationRow) {
    setBusyId(row.id);
    try {
      await apiSend(`/api/integrations/${row.id}`, 'PATCH', { enabled: !row.enabled });
      setRows((prev) => prev.map((item) => (item.id === row.id ? { ...item, enabled: !item.enabled } : item)));
      toast.success(row.enabled ? '集成已停用' : '集成已启用');
    } catch (error) {
      toast.error(errorMessage(error, '更新启用状态失败'));
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(row: IntegrationRow) {
    if (!window.confirm(`确认删除集成「${row.name}」？已保存的凭据将被移除，历史缺陷的外部单号保留。`)) return;
    setBusyId(row.id);
    try {
      await apiSend(`/api/integrations/${row.id}`, 'DELETE');
      setRows((prev) => prev.filter((item) => item.id !== row.id));
      toast.success('集成已删除');
    } catch (error) {
      toast.error(errorMessage(error, '删除集成失败'));
    } finally {
      setBusyId(null);
    }
  }

  if (projects.length === 0) {
    return (
      <EmptyState
        icon={<Webhook className="h-5 w-5" />}
        title="还没有可用项目"
        description="集成配置与 CI Token 需绑定到项目。请先创建项目，再配置通知 Webhook、缺陷同步与流水线接入。"
        actionLabel="创建项目"
        actionHref="/projects?create=1"
      />
    );
  }

  const availableTypes = INTEGRATION_TYPES.filter((type) => !rows.some((row) => row.type === type));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Label htmlFor="integration-project" className="mb-1.5">
            当前项目
          </Label>
          <Select
            id="integration-project"
            value={projectId}
            onChange={(event) => setProjectId(event.target.value)}
            className="h-9 w-auto min-w-[240px]"
          >
            {projects.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}（{item.key}）
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => loadRows()} disabled={loading}>
            <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} /> 刷新
          </Button>
          <Button
            size="sm"
            onClick={() => openCreate(availableTypes[0] || 'WEBHOOK')}
            disabled={availableTypes.length === 0}
            title={availableTypes.length === 0 ? '该项目已配置全部集成类型，可直接编辑' : undefined}
          >
            <Plus className="h-3.5 w-3.5" /> 新增集成
          </Button>
        </div>
      </div>

      {project ? <CiPanel project={project} apps={projectApps} canManageToken={canManageToken} /> : null}

      <div>
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 text-[15px] font-semibold text-ink">
            <BellRing className="h-4 w-4 text-brand-cyan" /> 通知与缺陷同步集成
            <span className="rounded-full border border-line px-2 py-0.5 text-[11.5px] font-normal tabular-nums text-muted">{rows.length}</span>
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {availableTypes.slice(0, 6).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => openCreate(type)}
                className="rounded-full border border-line bg-card px-2.5 py-1 text-[11.5px] text-muted transition-colors hover:border-brand/40 hover:text-ink"
              >
                + {INTEGRATION_LABELS[type] || type}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="grid gap-3 lg:grid-cols-2">
            {[0, 1].map((item) => (
              <Skeleton key={item} className="h-40 rounded-card" />
            ))}
          </div>
        ) : loadError ? (
          <div role="alert" className="flex items-center justify-between gap-3 rounded-card border border-danger/30 bg-danger/[0.08] px-4 py-3 text-[12.5px] text-red-200">
            <span>{loadError}</span>
            <Button size="sm" variant="secondary" onClick={() => loadRows()}>
              <RefreshCw className="h-3.5 w-3.5" /> 重试
            </Button>
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<Webhook className="h-5 w-5" />}
            title="尚未配置任何集成"
            description="添加 Webhook / 飞书 / 钉钉 / 企业微信 / Slack 机器人接收任务与缺陷通知；配置 Jira / Linear 后可将缺陷同步为外部工单并保存外部单号。本地演示可在 Webhook 地址填写当前站点 /api/demo/webhook 并勾选“允许本地/内网目标”。"
            actionLabel="新增集成"
            onAction={() => openCreate('WEBHOOK')}
          />
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            {rows.map((row) => (
              <Card key={row.id} className={cn(!row.enabled && 'opacity-70')}>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[14px] font-semibold text-ink">{row.name}</span>
                        <span className="rounded-control border border-line bg-sidebar/60 px-1.5 py-0.5 text-[11px] text-muted">{row.typeLabel}</span>
                        {DEFECT_TYPES.includes(row.type) ? (
                          <span className="rounded-full border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-[11px] text-violet-300">缺陷同步</span>
                        ) : null}
                        {row.enabled ? (
                          <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" /> 已启用
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-500">已停用</span>
                        )}
                      </div>
                      <p className="mt-1.5 break-all text-[12px] text-muted">{integrationSummary(row)}</p>
                      {row.hasSecret ? <p className="mt-1 text-[11.5px] text-slate-500">凭据已加密保存（前端脱敏展示）</p> : null}
                    </div>
                    <label className="flex shrink-0 cursor-pointer items-center gap-1.5 text-[11.5px] text-muted">
                      <input
                        type="checkbox"
                        className="h-3.5 w-3.5 accent-brand"
                        checked={row.enabled}
                        disabled={busyId === row.id}
                        onChange={() => handleToggle(row)}
                        aria-label={`启用或停用 ${row.name}`}
                      />
                      启用
                    </label>
                  </div>

                  {row.lastStatus ? (
                    <div
                      className={cn(
                        'mt-3 flex items-start gap-2 rounded-control border px-2.5 py-2 text-[11.5px]',
                        row.lastStatus === 'SUCCESS'
                          ? 'border-emerald-500/25 bg-emerald-500/[0.06] text-emerald-200'
                          : 'border-amber-500/25 bg-amber-500/[0.06] text-amber-200',
                      )}
                    >
                      {row.lastStatus === 'SUCCESS' ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" /> : <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
                      <div className="min-w-0">
                        <div className="font-medium">最近一次测试 / 使用：{row.lastStatus === 'SUCCESS' ? '成功' : '失败'}</div>
                        {row.lastMessage ? <div className="mt-0.5 break-words">{row.lastMessage}</div> : null}
                        {row.lastUsedAt ? <div className="mt-0.5 opacity-75">{formatRelative(row.lastUsedAt)} · {formatDateTime(row.lastUsedAt)}</div> : null}
                      </div>
                    </div>
                  ) : (
                    <p className="mt-3 text-[11.5px] text-muted">尚未测试或使用。点击“测试发送”可立即验证配置并查看成功/失败反馈。</p>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line/70 pt-3">
                    <Button size="sm" variant="secondary" disabled={busyId === row.id} onClick={() => handleTest(row)}>
                      {busyId === row.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                      {isNotificationType(row.type) ? '测试发送' : '测试连接'}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => openEdit(row)} disabled={busyId === row.id}>
                      <Settings2 className="h-3.5 w-3.5" /> 编辑
                    </Button>
                    <Button size="sm" variant="ghost" className="ml-auto text-red-300 hover:text-red-200" onClick={() => handleDelete(row)} disabled={busyId === row.id}>
                      <Trash2 className="h-3.5 w-3.5" /> 删除
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {project ? (
        <IntegrationDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          projectId={project.id}
          projectName={project.name}
          editing={editing}
          initialType={dialogType}
          onSaved={loadRows}
        />
      ) : null}
    </div>
  );
}
