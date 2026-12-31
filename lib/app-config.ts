import { z } from 'zod';
import { badRequest } from '@/lib/api/http';
import { summarizeOpenApi, type OpenApiSummary } from '@/lib/ai/openapi';
import { assertSafeResolvedTarget } from '@/lib/security/url-guard';
import { PLATFORMS } from '@/lib/constants';

export const appInputSchema = z.object({
  projectId: z.string().min(1, '请选择所属项目'),
  name: z.string().trim().min(2, '应用名称至少 2 个字符').max(80),
  platform: z.enum(PLATFORMS),
  baseUrl: z.string().trim().max(600).nullable().optional(),
  packageUrl: z.string().trim().max(600).nullable().optional(),
  packageName: z.string().trim().max(200).nullable().optional(),
  packageSize: z.coerce.number().int().min(0).max(200 * 1024 * 1024).nullable().optional(),
  repository: z.string().trim().max(500).nullable().optional(),
  requirementText: z.string().trim().max(8000).nullable().optional(),
  allowLocal: z.boolean().optional(),
  config: z.record(z.unknown()).optional(),
  openapiUrl: z.string().trim().max(500).nullable().optional(),
  openapiContent: z.string().max(300000).nullable().optional(),
});

export interface OpenApiConfigRecord extends OpenApiSummary {
  source: 'url' | 'text';
  sourceUrl?: string;
  parsedAt: string;
}

export interface AppConfig {
  allowLocal?: boolean;
  openapi?: OpenApiConfigRecord;
  [key: string]: unknown;
}

export function parseConfig(configJson: string | null | undefined): AppConfig {
  if (!configJson) return {};
  try {
    const parsed = JSON.parse(configJson) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as AppConfig;
    return {};
  } catch {
    return {};
  }
}

export async function resolveOpenApiConfig(input: {
  openapiUrl?: string | null;
  openapiContent?: string | null;
  allowLocal?: boolean;
}): Promise<OpenApiConfigRecord | null> {
  const url = input.openapiUrl?.trim();
  const content = input.openapiContent?.trim();
  if (!url && !content) return null;

  let raw = content || '';
  let source: 'url' | 'text' = 'text';
  if (url) {
    if (!/^https?:\/\//i.test(url)) {
      throw badRequest('OpenAPI 地址必须是 HTTP/HTTPS URL');
    }
    let target;
    try {
      target = await assertSafeResolvedTarget(url, { allowLocal: Boolean(input.allowLocal) });
    } catch (error) {
      if (error instanceof Error) throw badRequest(`OpenAPI 地址不可访问：${error.message}`);
      throw badRequest('OpenAPI 地址不可访问');
    }
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const response = await fetch(target.toString(), {
        signal: controller.signal,
        redirect: 'manual',
        headers: { Accept: 'application/json, text/yaml, text/plain, */*' },
      });
      clearTimeout(timer);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      raw = await response.text();
      source = 'url';
    } catch (error) {
      if (error instanceof Error) throw badRequest(`拉取 OpenAPI 文档失败：${error.message}`);
      throw badRequest('拉取 OpenAPI 文档失败');
    }
  }

  try {
    const summary = summarizeOpenApi(raw);
    if (summary.operationCount === 0) throw new Error('未识别到任何接口操作');
    return {
      ...summary,
      source,
      ...(source === 'url' && url ? { sourceUrl: url } : {}),
      parsedAt: new Date().toISOString(),
    };
  } catch (error) {
    throw badRequest(`OpenAPI 解析失败：${error instanceof Error ? error.message : '内容格式不正确'}`);
  }
}
