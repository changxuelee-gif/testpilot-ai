import { prisma } from '@/lib/db/prisma';
import { decryptJson } from '@/lib/security/crypto';
import { assertSafeResolvedTarget } from '@/lib/security/url-guard';
import type { IntegrationConfig } from '@/lib/integrations/notify';

export interface SyncDefectInput {
  id: string;
  projectId: string;
  title: string;
  description: string;
  reproSteps: string;
  expectedResult: string;
  actualResult: string;
  environment: string;
  severity: string;
  attachmentsJson: string;
}

export interface DefectSyncResult {
  attempted: boolean;
  success: boolean;
  system?: string;
  externalKey?: string | null;
  externalUrl?: string | null;
  error?: string;
}

function fallbackKey(defectId: string) {
  return `EXT-${defectId.slice(-6).toUpperCase()}`;
}

function buildDescription(defect: SyncDefectInput) {
  return [
    defect.description,
    '',
    `### 复现步骤\n${defect.reproSteps}`,
    `### 期望结果\n${defect.expectedResult}`,
    `### 实际结果\n${defect.actualResult}`,
    `### 环境\n${defect.environment}`,
  ].join('\n');
}

async function syncViaWebhook(config: IntegrationConfig, defect: SyncDefectInput, project: { name: string; key: string }): Promise<DefectSyncResult> {
  if (!config.url) return { attempted: true, success: false, system: 'WEBHOOK', error: 'Webhook 未配置 URL' };
  try {
    await assertSafeResolvedTarget(config.url, { allowLocal: config.allowLocal === true });
    const payload = {
      event: 'defect.created',
      timestamp: new Date().toISOString(),
      project: { id: project.key, name: project.name },
      defect: {
        id: defect.id,
        title: defect.title,
        description: defect.description,
        reproSteps: defect.reproSteps,
        expectedResult: defect.expectedResult,
        actualResult: defect.actualResult,
        environment: defect.environment,
        severity: defect.severity,
      },
    };
    const response = await fetch(config.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-TestPilot-Event': 'defect.created', 'User-Agent': 'TestPilot-AI/0.1' },
      body: JSON.stringify(payload),
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
    });
    const text = await response.text().catch(() => '');
    let body: Record<string, unknown> = {};
    try {
      body = JSON.parse(text) as Record<string, unknown>;
    } catch {
      body = {};
    }
    if (!response.ok) {
      return { attempted: true, success: false, system: 'WEBHOOK', error: `外部 Webhook 返回 HTTP ${response.status}：${text.slice(0, 160)}` };
    }
    const nested = (body.data && typeof body.data === 'object' ? body.data : {}) as Record<string, unknown>;
    const externalKey = String(body.key || body.issueKey || nested.key || nested.issueKey || fallbackKey(defect.id));
    const externalUrl = body.url || body.issueUrl || nested.url || nested.issueUrl;
    return {
      attempted: true,
      success: true,
      system: 'WEBHOOK',
      externalKey,
      externalUrl: typeof externalUrl === 'string' ? externalUrl : null,
    };
  } catch (error) {
    return { attempted: true, success: false, system: 'WEBHOOK', error: error instanceof Error ? error.message : 'Webhook 同步失败' };
  }
}

async function syncViaJira(config: IntegrationConfig, defect: SyncDefectInput): Promise<DefectSyncResult> {
  if (!config.baseUrl || !config.projectKey || !config.email || !config.apiToken) {
    return { attempted: true, success: false, system: 'JIRA', error: 'Jira 配置不完整（缺少地址、项目 Key、邮箱或 API Token）' };
  }
  try {
    const base = config.baseUrl.replace(/\/$/, '');
    const url = `${base}/rest/api/2/issue`;
    await assertSafeResolvedTarget(url, { allowLocal: config.allowLocal === true });
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${Buffer.from(`${config.email}:${config.apiToken}`).toString('base64')}`,
      },
      body: JSON.stringify({
        fields: {
          project: { key: config.projectKey },
          summary: defect.title,
          description: buildDescription(defect),
          issuetype: { name: config.issueType || 'Bug' },
          labels: ['testpilot-ai'],
        },
      }),
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
    });
    const text = await response.text().catch(() => '');
    let body: Record<string, unknown> = {};
    try {
      body = JSON.parse(text) as Record<string, unknown>;
    } catch {
      body = {};
    }
    if (!response.ok) {
      return { attempted: true, success: false, system: 'JIRA', error: `Jira 返回 HTTP ${response.status}：${text.slice(0, 160)}` };
    }
    const key = typeof body.key === 'string' ? body.key : fallbackKey(defect.id);
    return { attempted: true, success: true, system: 'JIRA', externalKey: key, externalUrl: `${base}/browse/${key}` };
  } catch (error) {
    return { attempted: true, success: false, system: 'JIRA', error: error instanceof Error ? error.message : 'Jira 同步失败' };
  }
}

async function syncViaLinear(config: IntegrationConfig, defect: SyncDefectInput): Promise<DefectSyncResult> {
  if (!config.apiToken || !config.teamId) {
    return { attempted: true, success: false, system: 'LINEAR', error: 'Linear 配置不完整（缺少 API Key 或 Team ID）' };
  }
  try {
    const endpoint = config.url || 'https://api.linear.app/graphql';
    await assertSafeResolvedTarget(endpoint, { allowLocal: config.allowLocal === true });
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: config.apiToken },
      body: JSON.stringify({
        query: `mutation CreateIssue($teamId: String!, $title: String!, $description: String!) {
          issueCreate(input: { teamId: $teamId, title: $title, description: $description }) {
            success
            issue { id identifier url }
          }
        }`,
        variables: { teamId: config.teamId, title: defect.title, description: buildDescription(defect) },
      }),
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
    });
    const text = await response.text().catch(() => '');
    let body: { data?: { issueCreate?: { success?: boolean; issue?: { identifier?: string; url?: string } } }; errors?: unknown } = {};
    try {
      body = JSON.parse(text) as typeof body;
    } catch {
      body = {};
    }
    const issue = body.data?.issueCreate?.issue;
    if (!response.ok || !body.data?.issueCreate?.success || !issue) {
      return { attempted: true, success: false, system: 'LINEAR', error: `Linear 返回异常：${text.slice(0, 160)}` };
    }
    return { attempted: true, success: true, system: 'LINEAR', externalKey: issue.identifier || fallbackKey(defect.id), externalUrl: issue.url || null };
  } catch (error) {
    return { attempted: true, success: false, system: 'LINEAR', error: error instanceof Error ? error.message : 'Linear 同步失败' };
  }
}

/** 将缺陷同步到项目首个启用的外部缺陷系统；任何失败均以返回值体现，不抛异常 */
export async function syncDefectToExternal(defect: SyncDefectInput): Promise<DefectSyncResult> {
  const project = await prisma.project.findUnique({ where: { id: defect.projectId }, select: { name: true, key: true } });
  if (!project) return { attempted: false, success: false, error: '项目不存在' };
  const integrations = await prisma.integration.findMany({
    where: { projectId: defect.projectId, enabled: true, type: { in: ['WEBHOOK', 'JIRA', 'LINEAR'] } },
    orderBy: { createdAt: 'asc' },
  });
  const integration = integrations.find((item) => {
    const config = decryptJson<IntegrationConfig>(item.configEncryptedJson);
    return config.syncDefects !== false;
  });
  if (!integration) return { attempted: false, success: false };

  const config = decryptJson<IntegrationConfig>(integration.configEncryptedJson);
  let result: DefectSyncResult;
  if (integration.type === 'JIRA') result = await syncViaJira(config, defect);
  else if (integration.type === 'LINEAR') result = await syncViaLinear(config, defect);
  else result = await syncViaWebhook(config, defect, project);

  await prisma.integration
    .update({
      where: { id: integration.id },
      data: {
        lastStatus: result.success ? 'SUCCESS' : 'FAILED',
        lastMessage: (result.success ? `缺陷 ${defect.title} 同步成功` : result.error || '同步失败').slice(0, 300),
        lastUsedAt: new Date(),
      },
    })
    .catch(() => undefined);
  return result;
}
