import { prisma } from '@/lib/db/prisma';
import { getEnv } from '@/lib/config';
import { decryptJson, maskSecret, signWebhookPayload } from '@/lib/security/crypto';
import { assertSafeResolvedTarget } from '@/lib/security/url-guard';
import { INTEGRATION_LABELS, NOTIFICATION_EVENT_LABELS } from '@/lib/constants';

export interface IntegrationConfig {
  url?: string;
  secret?: string;
  events?: string[];
  allowLocal?: boolean;
  baseUrl?: string;
  projectKey?: string;
  email?: string;
  apiToken?: string;
  teamId?: string;
  issueType?: string;
  [key: string]: unknown;
}

const MASKED = '••••••';
const SECRET_FIELDS = ['secret', 'apiToken', 'token', 'password'];

export function maskIntegrationConfig(config: IntegrationConfig): Record<string, unknown> {
  const masked: Record<string, unknown> = { ...config };
  for (const field of SECRET_FIELDS) {
    if (typeof config[field] === 'string' && config[field]) {
      masked[`${field}Masked`] = maskSecret(config[field] as string);
      masked[`has${field.charAt(0).toUpperCase()}${field.slice(1)}`] = true;
      delete masked[field];
    }
  }
  return masked;
}

export function mergeIntegrationConfig(existing: IntegrationConfig, incoming: IntegrationConfig): IntegrationConfig {
  const merged: IntegrationConfig = { ...existing };
  for (const [key, value] of Object.entries(incoming)) {
    if (value === undefined) continue;
    if (typeof value === 'string' && value.startsWith(MASKED)) continue;
    if (typeof value === 'string' && SECRET_FIELDS.includes(key) && value === '') {
      if (existing[key]) continue;
    }
    merged[key] = value;
  }
  return merged;
}

export interface DeliveryResult {
  success: boolean;
  statusCode: number | null;
  message: string;
  durationMs: number;
}

const NOTIFICATION_TYPES = new Set(['WEBHOOK', 'LARK', 'DINGTALK', 'WECOM', 'SLACK']);

function buildNotificationPayload(type: string, event: string, data: Record<string, unknown>, secret?: string) {
  const title = `[TestPilot AI] ${NOTIFICATION_EVENT_LABELS[event] || event}`;
  const lines = Object.entries(data)
    .filter(([, value]) => typeof value !== 'object' || value === null)
    .map(([key, value]) => `${key}: ${String(value)}`)
    .join('\n');
  const text = `${title}\n${lines}\n项目地址: ${getEnv().APP_URL}`;
  if (type === 'LARK') {
    return { msg_type: 'text', content: { text } };
  }
  if (type === 'DINGTALK') {
    const payload: Record<string, unknown> = { msgtype: 'text', text: { content: text } };
    if (secret) {
      // 钉钉加签占位：真实环境使用 timestamp + HMAC-SHA256 拼接 sign 参数
      payload.timestamp = Date.now();
    }
    return payload;
  }
  if (type === 'WECOM') return { msgtype: 'text', text: { content: text } };
  if (type === 'SLACK') return { text };
  return {
    event,
    timestamp: new Date().toISOString(),
    source: 'testpilot-ai',
    data,
  };
}

export async function sendIntegrationRequest(
  type: string,
  config: IntegrationConfig,
  payload: unknown,
): Promise<DeliveryResult> {
  const started = Date.now();
  if (!config.url) {
    return { success: false, statusCode: null, message: '集成配置缺少 Webhook URL', durationMs: 0 };
  }
  try {
    await assertSafeResolvedTarget(config.url, { allowLocal: config.allowLocal === true });
    const rawBody = JSON.stringify(payload);
    const headers: Record<string, string> = { 'Content-Type': 'application/json', 'User-Agent': 'TestPilot-AI/0.1' };
    if (type === 'WEBHOOK' && config.secret) {
      headers['X-TestPilot-Signature'] = signWebhookPayload(rawBody, String(config.secret));
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const response = await fetch(config.url, {
      method: 'POST',
      headers,
      body: rawBody,
      redirect: 'manual',
      signal: controller.signal,
    });
    const text = await response.text().catch(() => '');
    clearTimeout(timer);
    const durationMs = Date.now() - started;
    const success = response.status >= 200 && response.status < 300;
    return {
      success,
      statusCode: response.status,
      message: success
        ? `发送成功（HTTP ${response.status}）`
        : `接收端返回 HTTP ${response.status}：${text.slice(0, 160) || '无响应内容'}`,
      durationMs,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Webhook 发送失败';
    return { success: false, statusCode: null, message, durationMs: Date.now() - started };
  }
}

export async function testIntegration(integration: {
  id: string;
  type: string;
  configEncryptedJson: string;
}): Promise<DeliveryResult> {
  const config = decryptJson<IntegrationConfig>(integration.configEncryptedJson);

  if (integration.type === 'JIRA') {
    const started = Date.now();
    if (!config.baseUrl || !config.email || !config.apiToken) {
      return { success: false, statusCode: null, message: 'Jira 配置缺少地址、邮箱或 API Token', durationMs: 0 };
    }
    try {
      const url = `${config.baseUrl.replace(/\/$/, '')}/rest/api/2/myself`;
      await assertSafeResolvedTarget(url, { allowLocal: config.allowLocal === true });
      const response = await fetch(url, {
        headers: {
          Authorization: `Basic ${Buffer.from(`${config.email}:${config.apiToken}`).toString('base64')}`,
          Accept: 'application/json',
        },
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
      });
      const text = await response.text().catch(() => '');
      const success = response.ok;
      return {
        success,
        statusCode: response.status,
        message: success ? 'Jira 凭据校验成功' : `Jira 返回 HTTP ${response.status}：${text.slice(0, 140)}`,
        durationMs: Date.now() - started,
      };
    } catch (error) {
      return { success: false, statusCode: null, message: error instanceof Error ? error.message : 'Jira 校验失败', durationMs: Date.now() - started };
    }
  }

  if (integration.type === 'LINEAR') {
    const started = Date.now();
    if (!config.apiToken) return { success: false, statusCode: null, message: 'Linear 配置缺少 API Key', durationMs: 0 };
    try {
      const endpoint = config.url || 'https://api.linear.app/graphql';
      await assertSafeResolvedTarget(endpoint, { allowLocal: config.allowLocal === true });
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: config.apiToken },
        body: JSON.stringify({ query: '{ viewer { id name } }' }),
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
      });
      const text = await response.text().catch(() => '');
      const success = response.ok && !text.includes('"errors"');
      return {
        success,
        statusCode: response.status,
        message: success ? 'Linear 凭据校验成功' : `Linear 返回异常：${text.slice(0, 140)}`,
        durationMs: Date.now() - started,
      };
    } catch (error) {
      return { success: false, statusCode: null, message: error instanceof Error ? error.message : 'Linear 校验失败', durationMs: Date.now() - started };
    }
  }

  const payload = buildNotificationPayload(
    integration.type,
    'task.completed',
    { taskName: '集成测试消息', projectName: 'TestPilot 集成中心', score: '92.5', gatePassed: 'true' },
    config.secret,
  );
  return sendIntegrationRequest(integration.type, config, payload);
}

/** 异步分发项目通知，失败只记录在集成状态中，绝不影响主流程 */
export async function notifyProjectEvent(projectId: string, event: string, data: Record<string, unknown>) {
  const integrations = await prisma.integration.findMany({ where: { projectId, enabled: true } });
  await Promise.all(
    integrations
      .filter((integration) => NOTIFICATION_TYPES.has(integration.type))
      .map(async (integration) => {
        const config = decryptJson<IntegrationConfig>(integration.configEncryptedJson);
        const events = Array.isArray(config.events) ? config.events : [];
        if (events.length > 0 && !events.includes(event)) return;
        const payload = buildNotificationPayload(integration.type, event, data, config.secret);
        const result = await sendIntegrationRequest(integration.type, config, payload);
        await prisma.integration
          .update({
            where: { id: integration.id },
            data: {
              lastStatus: result.success ? 'SUCCESS' : 'FAILED',
              lastMessage: result.message.slice(0, 300),
              lastUsedAt: new Date(),
            },
          })
          .catch(() => undefined);
      }),
  ).catch(() => undefined);
}

export async function sendEventToIntegration(integrationId: string, event: string, data: Record<string, unknown>) {
  const integration = await prisma.integration.findUnique({ where: { id: integrationId } });
  if (!integration) return { success: false, statusCode: null, message: '集成不存在', durationMs: 0 };
  const config = decryptJson<IntegrationConfig>(integration.configEncryptedJson);
  const payload = buildNotificationPayload(integration.type, event, data, config.secret);
  return sendIntegrationRequest(integration.type, config, payload);
}

export function integrationTypeLabel(type: string) {
  return INTEGRATION_LABELS[type] || type;
}
