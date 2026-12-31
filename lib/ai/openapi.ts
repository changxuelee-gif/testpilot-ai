import type { CaseStep, GeneratedCase } from '@/lib/ai/types';

interface OpenApiOperation {
  summary?: string;
  description?: string;
  parameters?: Array<{ name?: string; in?: string; required?: boolean }>;
  requestBody?: {
    content?: Record<string, { schema?: { required?: string[]; properties?: Record<string, unknown> } }>;
  };
  responses?: Record<
    string,
    {
      description?: string;
      content?: Record<string, { schema?: { required?: string[]; properties?: Record<string, unknown> } }>;
    }
  >;
}

interface OpenApiDoc {
  openapi?: string;
  swagger?: string;
  info?: { title?: string; version?: string };
  servers?: Array<{ url?: string }>;
  paths?: Record<string, Record<string, OpenApiOperation>>;
}

const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete'];

export function parseOpenApi(content: string): OpenApiDoc {
  const trimmed = content.trim();
  if (!trimmed) throw new Error('OpenAPI 内容为空');

  // 支持 JSON；同时兼容简单的 YAML 片段（paths/method 行缩进解析）
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as OpenApiDoc;
      if (!parsed.paths || typeof parsed.paths !== 'object') {
        throw new Error('文档缺少 paths 对象');
      }
      return parsed;
    } catch (error) {
      if (error instanceof Error && error.message.includes('paths')) throw error;
      throw new Error('OpenAPI JSON 解析失败，请检查语法');
    }
  }

  const paths: Record<string, Record<string, OpenApiOperation>> = {};
  let currentPath: string | null = null;
  const lines = trimmed.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.replace(/\t/g, '  ');
    const trimmedLine = line.trim();
    if (!trimmedLine || trimmedLine.startsWith('#')) continue;
    const pathMatch = trimmedLine.match(/^["']?(\/[^"':]+)["']?:\s*$/);
    if (pathMatch) {
      currentPath = pathMatch[1];
      paths[currentPath] = paths[currentPath] || {};
      continue;
    }
    if (currentPath) {
      const methodMatch = trimmedLine.match(/^(get|post|put|patch|delete):\s*$/i);
      if (methodMatch) {
        paths[currentPath][methodMatch[1].toLowerCase()] = {};
      }
    }
    const serverMatch = trimmedLine.match(/^-\s*url:\s*["']?([^"'\s]+)["']?/);
    if (serverMatch) {
      // 仅保留首个 server 信息会在下方以占位形式返回
      (paths as Record<string, unknown>).__server = serverMatch[1] as unknown as Record<string, OpenApiOperation>;
    }
  }
  if (Object.keys(paths).length === 0) {
    throw new Error('未在文档中识别到 paths，请粘贴 JSON 或 YAML 格式的 OpenAPI 文档');
  }
  const server = (paths as Record<string, unknown>).__server;
  delete (paths as Record<string, unknown>).__server;
  return {
    openapi: '3.0.0',
    info: { title: 'OpenAPI 文档', version: '1.0.0' },
    servers: typeof server === 'string' ? [{ url: server }] : [],
    paths,
  };
}

export interface OpenApiSummary {
  title: string;
  version: string;
  pathCount: number;
  operationCount: number;
  operations: Array<{ method: string; path: string; summary: string }>;
}

/** 解析并提取 OpenAPI 文档摘要，用于展示与后续用例生成 */
export function summarizeOpenApi(content: string): OpenApiSummary {
  const doc = parseOpenApi(content);
  const operations: OpenApiSummary['operations'] = [];
  for (const [path, pathItem] of Object.entries(doc.paths || {})) {
    for (const method of HTTP_METHODS) {
      const op = pathItem[method];
      if (!op) continue;
      operations.push({ method: method.toUpperCase(), path, summary: op.summary || op.description || '' });
    }
  }
  return {
    title: doc.info?.title || 'OpenAPI 文档',
    version: doc.info?.version || '1.0.0',
    pathCount: Object.keys(doc.paths || {}).length,
    operationCount: operations.length,
    operations,
  };
}

function operationId(method: string, path: string) {
  return `${method.toUpperCase()} ${path}`;
}

function buildHappyCase(doc: OpenApiDoc, method: string, path: string, op: OpenApiOperation): GeneratedCase {
  const apiTitle = doc.info?.title || 'OpenAPI';
  const summary = op.summary || op.description || '';
  const successCode =
    Object.keys(op.responses || {}).find((code) => code.startsWith('2')) || '200';
  const requestSchema = op.requestBody?.content
    ? Object.values(op.requestBody.content)[0]?.schema
    : undefined;
  const responseSchema = op.responses?.[successCode]?.content
    ? Object.values(op.responses[successCode].content || {})[0]?.schema
    : undefined;

  const bodyExample: Record<string, unknown> = {};
  for (const field of requestSchema?.required || []) {
    const prop = (requestSchema?.properties?.[field] || {}) as { example?: unknown; type?: string };
    bodyExample[field] =
      prop.example ?? (prop.type === 'number' || prop.type === 'integer' ? 1 : prop.type === 'boolean' ? true : `demo_${field}`);
  }
  const assertions: Array<Record<string, unknown>> = [];
  for (const field of responseSchema?.required || []) {
    assertions.push({ path: field, operator: 'exists', value: true });
  }
  const inputPayload: Record<string, unknown> = {
    method: method.toUpperCase(),
    path,
    headers: method !== 'get' ? { 'Content-Type': 'application/json' } : undefined,
    body: Object.keys(bodyExample).length ? bodyExample : undefined,
    expectedStatus: Number(successCode) || 200,
    assertions,
  };
  const step: CaseStep = {
    action: 'api_request',
    target: path,
    input: JSON.stringify(inputPayload),
    expected: `HTTP ${successCode}，响应满足 ${apiTitle} 契约`,
  };
  const queryParams = (op.parameters || []).filter((p) => p.in === 'query' || p.in === 'path');
  return {
    title: `${operationId(method, path)} · ${summary || '正常请求校验'}`.slice(0, 100),
    module: '接口契约',
    priority: method === 'delete' ? 'P1' : 'P0',
    type: 'API',
    steps: [step],
    expectedResult: `返回 HTTP ${successCode}，JSON 结构包含契约声明字段${queryParams.length ? '，参数校验生效' : ''}`,
    tags: ['openapi', method, 'ai', ...(queryParams.length ? ['参数'] : [])],
  };
}

export function generateCasesFromOpenApi(content: string): GeneratedCase[] {
  const doc = parseOpenApi(content);
  const operations: Array<{ method: string; path: string; op: OpenApiOperation }> = [];
  for (const [path, methods] of Object.entries(doc.paths || {})) {
    for (const method of HTTP_METHODS) {
      const op = methods?.[method];
      if (op && typeof op === 'object') operations.push({ method, path, op });
    }
  }
  if (operations.length === 0) throw new Error('OpenAPI 文档中没有可识别的 HTTP 操作');

  const cases: GeneratedCase[] = [];
  const seen = new Set<string>();
  for (const item of operations.slice(0, 8)) {
    const itemCase = buildHappyCase(doc, item.method, item.path, item.op);
    if (!seen.has(itemCase.title)) {
      cases.push(itemCase);
      seen.add(itemCase.title);
    }
  }

  const first = operations[0];
  const extras: GeneratedCase[] = [
    {
      title: `${operationId(first.method, first.path)} · 未授权访问拦截`,
      module: '认证与权限',
      priority: 'P0',
      type: 'SECURITY',
      steps: [
        {
          action: 'api_request',
          target: first.path,
          input: JSON.stringify({
            method: first.method.toUpperCase(),
            path: first.path,
            headers: { 'X-Test-Role': 'anonymous' },
            expectedStatus: 401,
          }),
          expected: '未携带有效凭证时返回 401/403，不泄露业务数据',
        },
      ],
      expectedResult: '未授权请求被拒绝，响应不包含敏感字段',
      tags: ['openapi', 'security', 'ai'],
    },
    {
      title: `${operationId(first.method, first.path)} · 异常参数校验`,
      module: '异常与边界',
      priority: 'P1',
      type: 'API',
      steps: [
        {
          action: 'api_request',
          target: first.path,
          input: JSON.stringify({
            method: first.method.toUpperCase(),
            path: `${first.path}?__invalid=1`,
            headers: { 'Content-Type': 'application/json' },
            expectedStatus: 400,
          }),
          expected: '非法参数返回 4xx 且包含可读错误信息，不出现 5xx',
        },
      ],
      expectedResult: '接口对异常输入有明确校验与错误码',
      tags: ['openapi', 'negative', 'ai'],
    },
    {
      title: `${doc.info?.title || '接口服务'} · 核心接口响应时间`,
      module: '性能基线',
      priority: 'P1',
      type: 'PERFORMANCE',
      steps: [
        {
          action: 'api_request',
          target: first.path,
          input: JSON.stringify({
            method: first.method.toUpperCase(),
            path: first.path,
            expectedStatus: 200,
            thresholdMs: 1500,
          }),
          expected: 'P95 响应时间 ≤ 1500ms',
        },
      ],
      expectedResult: '核心接口在基线阈值内稳定响应',
      tags: ['openapi', 'performance', 'ai'],
    },
    {
      title: `${first.path} · 响应头与敏感信息检查`,
      module: '安全与隐私',
      priority: 'P1',
      type: 'SECURITY',
      steps: [
        {
          action: 'api_request',
          target: first.path,
          input: JSON.stringify({
            method: first.method.toUpperCase(),
            path: first.path,
            expectedStatus: 200,
            securityCheck: true,
          }),
          expected: '不泄露堆栈、内网地址、密钥等敏感信息',
        },
      ],
      expectedResult: '响应头安全且响应体不含敏感信息',
      tags: ['openapi', 'privacy', 'ai'],
    },
    {
      title: `${operationId(first.method, first.path)} · 响应结构兼容性`,
      module: '接口契约',
      priority: 'P2',
      type: 'API',
      steps: [
        {
          action: 'api_request',
          target: first.path,
          input: JSON.stringify({
            method: first.method.toUpperCase(),
            path: first.path,
            expectedStatus: 200,
            assertions: [{ path: '$root', operator: 'exists', value: true }],
          }),
          expected: 'Content-Type 为 JSON，根结构稳定',
        },
      ],
      expectedResult: '接口响应结构保持向后兼容',
      tags: ['openapi', 'contract', 'ai'],
    },
  ];

  for (const extra of extras) {
    if (cases.length >= 5 && operations.length >= 5) break;
    if (!seen.has(extra.title)) {
      cases.push(extra);
      seen.add(extra.title);
    }
  }
  return cases.slice(0, 12);
}
