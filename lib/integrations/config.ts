import { z } from 'zod';
import { INTEGRATION_TYPES, NOTIFICATION_EVENTS } from '@/lib/constants';
import { validateTargetUrl } from '@/lib/security/url-guard';
import { badRequest } from '@/lib/api/http';

const NOTIFICATION_TYPES = new Set(['WEBHOOK', 'LARK', 'DINGTALK', 'WECOM', 'SLACK']);
export const DEFECT_SYNC_TYPES = new Set(['WEBHOOK', 'JIRA', 'LINEAR']);

export const integrationCreateSchema = z.object({
  projectId: z.string().min(1, '请选择所属项目'),
  type: z.enum(INTEGRATION_TYPES),
  name: z.string().trim().max(80).optional(),
  enabled: z.boolean().default(true),
  config: z.record(z.unknown()).default({}),
});

export const integrationUpdateSchema = z.object({
  name: z.string().trim().max(80).optional(),
  enabled: z.boolean().optional(),
  config: z.record(z.unknown()).optional(),
});

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function validateUrlField(label: string, raw: string, allowLocal: boolean): string {
  if (!raw) throw badRequest(`${label}不能为空`);
  try {
    const url = validateTargetUrl(raw, { allowLocal });
    return url.toString();
  } catch (error) {
    throw badRequest(error instanceof Error ? error.message.replace(/^测试目标/, label) : `${label}不合法`);
  }
}

function cleanEvents(value: unknown): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw badRequest('通知事件必须是数组');
  const allowed = new Set<string>(NOTIFICATION_EVENTS);
  const events = value.map((item) => String(item));
  const invalid = events.filter((item) => !allowed.has(item));
  if (invalid.length) throw badRequest(`存在不支持的通知事件：${invalid.join(', ')}`);
  return Array.from(new Set(events));
}

/**
 * 校验并规范化集成配置，只保留白名单字段。
 * 新建时应要求完整必填项；更新时允许省略敏感字段以沿用已保存凭据。
 */
export function sanitizeIntegrationConfig(
  type: string,
  incoming: Record<string, unknown>,
  existing: Record<string, unknown> = {},
): Record<string, unknown> {
  const allowLocal = incoming.allowLocal === true || existing.allowLocal === true;
  const pickSecret = (key: string) => str(incoming[key]) || (incoming[key] === undefined ? str(existing[key]) : '');

  if (NOTIFICATION_TYPES.has(type)) {
    const url = str(incoming.url) || (incoming.url === undefined ? str(existing.url) : '');
    const cleanUrl = validateUrlField('Webhook 地址', url, allowLocal);
    const result: Record<string, unknown> = {
      url: cleanUrl,
      allowLocal,
      events: incoming.events !== undefined ? cleanEvents(incoming.events) : cleanEvents(existing.events),
    };
    const secret = incoming.secret === undefined ? existing.secret : str(incoming.secret);
    if (secret) result.secret = String(secret);
    if (type === 'WEBHOOK') {
      result.syncDefects = incoming.syncDefects !== undefined ? incoming.syncDefects !== false : existing.syncDefects !== false;
      const customHeaders = incoming.customHeaders;
      if (customHeaders && typeof customHeaders === 'object' && !Array.isArray(customHeaders)) {
        const entries = Object.entries(customHeaders as Record<string, unknown>)
          .filter(([key]) => /^[a-zA-Z0-9-]{1,40}$/.test(key))
          .slice(0, 10)
          .map(([key, value]) => [key, String(value).slice(0, 300)]);
        if (entries.length) result.customHeaders = Object.fromEntries(entries);
      }
    }
    return result;
  }

  if (type === 'JIRA') {
    const baseUrl = str(incoming.baseUrl) || (incoming.baseUrl === undefined ? str(existing.baseUrl) : '');
    const cleanBase = validateUrlField('Jira 地址', baseUrl, allowLocal).replace(/\/$/, '');
    const projectKey = str(incoming.projectKey) || (incoming.projectKey === undefined ? str(existing.projectKey) : '');
    const email = str(incoming.email) || (incoming.email === undefined ? str(existing.email) : '');
    const apiToken = pickSecret('apiToken');
    if (!projectKey) throw badRequest('Jira 项目 Key 不能为空');
    if (!email || !email.includes('@')) throw badRequest('请填写有效的 Jira 账号邮箱');
    if (!apiToken) throw badRequest('Jira API Token 不能为空');
    return {
      baseUrl: cleanBase,
      projectKey: projectKey.toUpperCase(),
      email,
      apiToken,
      issueType: str(incoming.issueType) || str(existing.issueType) || 'Bug',
      allowLocal,
      syncDefects: true,
    };
  }

  if (type === 'LINEAR') {
    const apiToken = pickSecret('apiToken');
    const teamId = str(incoming.teamId) || (incoming.teamId === undefined ? str(existing.teamId) : '');
    if (!apiToken) throw badRequest('Linear API Key 不能为空');
    if (!teamId) throw badRequest('Linear Team ID 不能为空');
    const endpointRaw = str(incoming.url) || (incoming.url === undefined ? str(existing.url) : '');
    const result: Record<string, unknown> = { apiToken, teamId, allowLocal, syncDefects: true };
    if (endpointRaw) result.url = validateUrlField('Linear API 地址', endpointRaw, allowLocal);
    return result;
  }

  throw badRequest('不支持的集成类型');
}
