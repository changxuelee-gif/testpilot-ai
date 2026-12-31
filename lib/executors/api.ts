import { assertSafeResolvedTarget } from '@/lib/security/url-guard';
import { resolveEndpoint } from '@/lib/security/url-guard';
import {
  getAllowLocal,
  makeLog,
  truncateJson,
  type CaseExecutionInput,
  type ExecutionOutput,
  type ExecutableApp,
  type ExecutableCase,
  type LogEntry,
} from '@/lib/executors/types';

interface Assertion {
  path: string;
  operator: string;
  value?: unknown;
}

export interface ApiRequestPayload {
  method: string;
  path: string;
  headers?: Record<string, string>;
  body?: unknown;
  expectedStatus?: number;
  assertions?: Assertion[];
  thresholdMs?: number;
  securityCheck?: boolean;
}

const SAFE_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']);
const BLOCKED_HEADERS = new Set(['host', 'content-length', 'connection', 'transfer-encoding', 'upgrade']);

export function extractApiRequest(testCase: ExecutableCase): ApiRequestPayload {
  const step = testCase.steps.find((s) => s.action === 'api_request');
  const fallback: ApiRequestPayload = { method: 'GET', path: '/' };
  if (!step) return fallback;
  let payload: Partial<ApiRequestPayload> = {};
  const input = (step.input || '').trim();
  if (input.startsWith('{')) {
    try {
      payload = JSON.parse(input) as Partial<ApiRequestPayload>;
    } catch {
      payload = {};
    }
  }
  let expectedStatus = typeof payload.expectedStatus === 'number' ? payload.expectedStatus : undefined;
  if (expectedStatus === undefined) {
    const match = `${step.expected} ${testCase.expectedResult}`.match(/HTTP\s*(\d{3})/i);
    if (match) expectedStatus = Number(match[1]);
  }
  let assertions = Array.isArray(payload.assertions) ? payload.assertions : [];
  if (!assertions.length) {
    const match = (step.input || '').match(/断言[：:]\s*(.+)/);
    if (match) {
      assertions = match[1]
        .split(',')
        .map((part): Assertion | null => {
          const [path, operator, ...rest] = part.trim().split(/\s+/);
          return path ? { path, operator: operator || 'exists', value: rest.join(' ') || true } : null;
        })
        .filter((item): item is Assertion => item !== null);
    }
  }
  return {
    method: String(payload.method || (step as { method?: string }).method || 'GET').toUpperCase(),
    path: String(payload.path || step.target || '/'),
    headers: payload.headers && typeof payload.headers === 'object' ? payload.headers : undefined,
    body: payload.body,
    expectedStatus,
    assertions,
    thresholdMs: typeof payload.thresholdMs === 'number' ? payload.thresholdMs : undefined,
    securityCheck: payload.securityCheck === true,
  };
}

function sanitizeHeaders(headers: Record<string, string> | undefined, defaultJson: boolean): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers || {})) {
    if (BLOCKED_HEADERS.has(key.toLowerCase())) continue;
    result[key] = String(value).slice(0, 500);
  }
  if (defaultJson && !Object.keys(result).some((key) => key.toLowerCase() === 'content-type')) {
    result['Content-Type'] = 'application/json';
  }
  return result;
}

export function getByPath(root: unknown, jsonPath: string): { exists: boolean; value: unknown } {
  const path = jsonPath.replace(/^\$\.?/, '').replace(/^\[|\]$/g, '');
  if (!path || path === 'root') return { exists: true, value: root };
  const segments = path.replace(/\[(\d+)\]/g, '.$1').split('.').filter(Boolean);
  let current: unknown = root;
  for (const segment of segments) {
    if (current === null || current === undefined) return { exists: false, value: undefined };
    if (Array.isArray(current)) {
      const index = Number(segment);
      if (!Number.isInteger(index) || index < 0 || index >= current.length) return { exists: false, value: undefined };
      current = current[index];
    } else if (typeof current === 'object') {
      if (!(segment in (current as Record<string, unknown>))) return { exists: false, value: undefined };
      current = (current as Record<string, unknown>)[segment];
    } else {
      return { exists: false, value: undefined };
    }
  }
  return { exists: true, value: current };
}

function evaluateAssertion(root: unknown, assertion: Assertion): { passed: boolean; actual: unknown; message: string } {
  const { exists, value } = getByPath(root, assertion.path);
  const op = assertion.operator.toLowerCase();
  let passed = false;
  switch (op) {
    case 'exists':
      passed = assertion.value === false ? !exists : exists;
      break;
    case 'eq':
    case 'equals':
      passed = exists && String(value) === String(assertion.value);
      break;
    case 'neq':
    case 'not_equals':
      passed = exists && String(value) !== String(assertion.value);
      break;
    case 'contains':
      passed = exists && String(value).includes(String(assertion.value));
      break;
    case 'gt':
      passed = exists && Number(value) > Number(assertion.value);
      break;
    case 'gte':
      passed = exists && Number(value) >= Number(assertion.value);
      break;
    case 'lt':
      passed = exists && Number(value) < Number(assertion.value);
      break;
    case 'lte':
      passed = exists && Number(value) <= Number(assertion.value);
      break;
    case 'type':
      passed = exists && typeof value === String(assertion.value);
      break;
    default:
      passed = false;
  }
  return {
    passed,
    actual: value,
    message: `${assertion.path} ${assertion.operator} ${assertion.value === undefined ? '' : String(assertion.value)} → 实际 ${truncateJson(value, 120)}`,
  };
}

function safeBody(body: unknown): string | undefined {
  if (body === undefined || body === null) return undefined;
  if (typeof body === 'string') return body;
  return JSON.stringify(body);
}

function buildUrl(app: ExecutableApp, payload: ApiRequestPayload): string {
  if (!app.baseUrl) throw new Error('应用未配置 baseUrl，无法发起接口请求');
  return resolveEndpoint(app.baseUrl, payload.path || '/');
}

function parseBody(text: string, contentType: string): unknown {
  if (contentType.includes('json') || /^\s*[[{]/.test(text)) {
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }
  return text;
}

interface RawResponse {
  status: number;
  headers: Record<string, string>;
  text: string;
  json: unknown;
  durationMs: number;
  sizeBytes: number;
  contentType: string;
  resolvedUrl: string;
  method: string;
}

class RequestFailure extends Error {
  durationMs: number;
  constructor(message: string, durationMs: number) {
    super(message);
    this.durationMs = durationMs;
  }
}

async function performRequest(
  url: string,
  payload: Pick<ApiRequestPayload, 'method' | 'headers' | 'body'>,
  allowLocal: boolean,
): Promise<RawResponse> {
  const method = SAFE_METHODS.has((payload.method || 'GET').toUpperCase()) ? payload.method.toUpperCase() : 'GET';
  const hasBody = !['GET', 'HEAD'].includes(method) && payload.body !== undefined && payload.body !== null;
  const started = Date.now();
  try {
    await assertSafeResolvedTarget(url, { allowLocal });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);
    const response = await fetch(url, {
      method,
      headers: sanitizeHeaders(payload.headers, hasBody),
      body: hasBody ? safeBody(payload.body) : undefined,
      redirect: 'manual',
      signal: controller.signal,
    });
    const text = await response.text();
    clearTimeout(timer);
    const headers: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      headers[key.toLowerCase()] = value;
    });
    const contentType = headers['content-type'] || '';
    const durationMs = Date.now() - started;
    return {
      status: response.status,
      headers,
      text,
      json: parseBody(text, contentType),
      durationMs,
      sizeBytes: Buffer.byteLength(text, 'utf8'),
      contentType,
      resolvedUrl: url,
      method,
    };
  } catch (error) {
    const durationMs = Date.now() - started;
    const message =
      error instanceof Error
        ? error.name === 'AbortError'
          ? '请求超时（12s）'
          : error.message
        : '请求失败';
    throw new RequestFailure(message, durationMs);
  }
}

const SENSITIVE_PATTERN = /(password\s*[:=]|secret\s*[:=]|api[_-]?key\s*[:=]|stack\s*[:=]|traceback|jdbc:|mongodb:\/\/|begin private key|internal server error)/i;

function analyzeSecurityHeaders(response: RawResponse, allowLocal: boolean, bodyText: string) {
  const h = response.headers;
  const issues: Array<{ id: string; severity: 'high' | 'medium' | 'low'; message: string; deduction: number }> = [];
  const isHttps = response.resolvedUrl.startsWith('https://');
  if (!isHttps && !allowLocal) {
    issues.push({ id: 'no-https', severity: 'high', message: '未使用 HTTPS 传输', deduction: 20 });
  }
  if (!h['content-security-policy']) {
    issues.push({ id: 'no-csp', severity: 'medium', message: '缺少 Content-Security-Policy 响应头', deduction: 12 });
  }
  if (!h['x-frame-options'] && !(h['content-security-policy'] || '').includes('frame-ancestors')) {
    issues.push({ id: 'no-frame-options', severity: 'medium', message: '缺少 X-Frame-Options / frame-ancestors 防点击劫持策略', deduction: 10 });
  }
  if (!h['x-content-type-options']) {
    issues.push({ id: 'no-nosniff', severity: 'medium', message: '缺少 X-Content-Type-Options: nosniff', deduction: 10 });
  }
  if (!h['referrer-policy']) {
    issues.push({ id: 'no-referrer-policy', severity: 'low', message: '缺少 Referrer-Policy', deduction: 6 });
  }
  if (h['x-powered-by']) {
    issues.push({ id: 'powered-by', severity: 'low', message: 'X-Powered-By 暴露技术栈', deduction: 8 });
  }
  const sensitiveMatch = bodyText.match(SENSITIVE_PATTERN);
  if (sensitiveMatch) {
    issues.push({ id: 'sensitive-body', severity: 'high', message: `响应体疑似包含敏感信息：${sensitiveMatch[0]}`, deduction: 25 });
  }
  if (allowLocal && !isHttps) {
    // 本地示例允许 http，不以 HTTPS 扣分，但仍在日志中标注
  }
  const privacyScore = Math.max(0, 100 - issues.reduce((sum, issue) => sum + issue.deduction, 0));
  return { issues, privacyScore, isHttps, sensitiveMatch: sensitiveMatch?.[0] };
}

export async function runApiCase(input: CaseExecutionInput): Promise<ExecutionOutput> {
  const started = Date.now();
  const logs: LogEntry[] = [];
  const allowLocal = getAllowLocal(input.app);
  const payload = extractApiRequest(input.testCase);
  logs.push(makeLog('info', `接口断言编排：${payload.method} ${payload.path}（执行方式：${input.executionMode}）`));
  try {
    const url = buildUrl(input.app, payload);
    const response = await performRequest(url, payload, allowLocal);
    const thresholdMs = payload.thresholdMs ?? 3000;
    const expectedStatus = payload.expectedStatus;
    const statusOk = expectedStatus ? response.status === expectedStatus : response.status >= 200 && response.status < 300;
    const assertions = payload.assertions || [];
    const assertionResults = assertions.map((assertion) => {
      const outcome = evaluateAssertion(response.json, assertion);
      logs.push(makeLog(outcome.passed ? 'success' : 'error', `断言 ${outcome.message}`));
      return { ...assertion, passed: outcome.passed, actual: outcome.actual, message: outcome.message };
    });
    const assertionsOk = assertionResults.every((item) => item.passed);
    const timeOk = response.durationMs <= thresholdMs;
    const passed = statusOk && assertionsOk && timeOk;
    const errorMessage = !statusOk
      ? `状态码断言失败：期望 ${expectedStatus ?? '2xx'}，实际 ${response.status}`
      : !assertionsOk
        ? `JSON 断言失败：${assertionResults.find((item) => !item.passed)?.message || '断言不匹配'}`
        : !timeOk
          ? `响应时间 ${response.durationMs}ms 超过阈值 ${thresholdMs}ms`
          : undefined;
    logs.push(makeLog('info', `请求完成：HTTP ${response.status}，${response.durationMs}ms，响应体 ${response.sizeBytes} bytes`));
    logs.push(makeLog('info', `响应摘要：${truncateJson(response.json, 500)}`));
    if (passed) logs.push(makeLog('success', '接口状态码、响应时间与 JSON 断言全部通过'));
    else logs.push(makeLog('error', errorMessage!));
    const score = passed ? 100 : !statusOk ? 35 : !assertionsOk ? 55 : 70;
    return {
      status: passed ? 'PASSED' : 'FAILED',
      durationMs: Date.now() - started,
      score,
      metrics: {
        method: response.method,
        url: response.resolvedUrl,
        statusCode: response.status,
        expectedStatus: expectedStatus ?? '2xx',
        responseTimeMs: response.durationMs,
        thresholdMs,
        contentType: response.contentType,
        responseSize: response.sizeBytes,
        assertions: assertionResults,
        responsePreview: truncateJson(response.json, 1200),
        executor: 'api-http',
      },
      errorMessage,
      logs,
      artifacts: [],
      executor: 'api-http',
      simulated: false,
      executorLabel: 'API HTTP 真实检查',
    };
  } catch (error) {
    const durationMs = Date.now() - started;
    const message = error instanceof Error ? error.message : '接口请求失败';
    logs.push(makeLog('error', `真实接口请求失败：${message}`));
    return {
      status: 'FAILED',
      durationMs,
      score: 0,
      metrics: { error: message, executor: 'api-http' },
      errorMessage: message,
      logs,
      artifacts: [],
      executor: 'api-http',
      simulated: false,
      executorLabel: 'API HTTP 真实检查',
    };
  }
}

export async function runApiPerformance(input: CaseExecutionInput): Promise<ExecutionOutput> {
  const started = Date.now();
  const logs: LogEntry[] = [];
  const allowLocal = getAllowLocal(input.app);
  const payload = extractApiRequest(input.testCase);
  const thresholdMs = payload.thresholdMs ?? 1500;
  try {
    const url = buildUrl(input.app, payload);
    logs.push(makeLog('info', `性能采样：${payload.method} ${url}，阈值 ${thresholdMs}ms`));
    const response = await performRequest(url, { method: payload.method, headers: payload.headers, body: payload.body }, allowLocal);
    const statusOk = response.status >= 200 && response.status < 500;
    const timeOk = response.durationMs <= thresholdMs;
    const passed = statusOk && timeOk;
    const errorMessage = !statusOk
      ? `接口返回异常状态 HTTP ${response.status}`
      : !timeOk
        ? `响应时间 ${response.durationMs}ms 超过性能基线 ${thresholdMs}ms`
        : undefined;
    logs.push(makeLog(passed ? 'success' : 'error', `采样完成：HTTP ${response.status}，${response.durationMs}ms，${response.sizeBytes} bytes`));
    return {
      status: passed ? 'PASSED' : 'FAILED',
      durationMs: Date.now() - started,
      score: passed ? 100 : !statusOk ? 30 : Math.max(30, Math.round((thresholdMs / response.durationMs) * 80)),
      metrics: {
        p95ResponseMs: response.durationMs,
        responseTimeMs: response.durationMs,
        thresholdMs,
        httpStatus: response.status,
        contentBytes: response.sizeBytes,
        samples: [response.durationMs],
      },
      errorMessage,
      logs,
      artifacts: [],
      executor: 'api-http',
      simulated: false,
      executorLabel: 'API HTTP 真实性能采样',
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : '性能采样失败';
    logs.push(makeLog('error', message));
    return {
      status: 'FAILED',
      durationMs: Date.now() - started,
      score: 0,
      metrics: { error: message },
      errorMessage: message,
      logs,
      artifacts: [],
      executor: 'api-http',
      simulated: false,
      executorLabel: 'API HTTP 真实性能采样',
    };
  }
}

export async function runHttpProbeSecurity(input: CaseExecutionInput, urlOverride?: string): Promise<ExecutionOutput> {
  const started = Date.now();
  const logs: LogEntry[] = [];
  const allowLocal = getAllowLocal(input.app);
  const url = urlOverride || input.app.baseUrl;
  if (!url) {
    const message = '应用未配置 baseUrl，无法执行安全隐私响应头检查';
    return {
      status: 'FAILED',
      durationMs: 0,
      score: 0,
      metrics: { error: message },
      errorMessage: message,
      logs: [makeLog('error', message)],
      artifacts: [],
      executor: 'api-http',
      simulated: false,
      executorLabel: 'HTTP 安全响应头真实检查',
    };
  }
  try {
    logs.push(makeLog('info', `安全隐私基线检查（仅访问已配置目标）：${url}`));
    const response = await performRequest(url, { method: 'GET', headers: { Accept: 'application/json,text/html;q=0.9,*/*;q=0.8' } }, allowLocal);
    const analysis = analyzeSecurityHeaders(response, allowLocal, response.text);
    const statusOk = response.status >= 200 && response.status < 500;
    const passed = statusOk && analysis.privacyScore >= 70;
    const errorMessage = !statusOk
      ? `目标返回 HTTP ${response.status}`
      : !passed
        ? `安全隐私评分 ${analysis.privacyScore} 低于阈值 70：${analysis.issues.map((issue) => issue.message).join('；')}`
        : undefined;
    logs.push(makeLog(statusOk ? 'info' : 'error', `HTTP ${response.status}，${response.durationMs}ms，隐私安全评分 ${analysis.privacyScore}`));
    for (const issue of analysis.issues) {
      logs.push(makeLog(issue.severity === 'high' ? 'error' : 'warn', `${issue.message}（-${issue.deduction}）`));
    }
    if (passed) logs.push(makeLog('success', '未发现高风险安全隐私问题'));
    return {
      status: passed ? 'PASSED' : 'FAILED',
      durationMs: Date.now() - started,
      score: analysis.privacyScore,
      metrics: {
        privacyScore: analysis.privacyScore,
        isHttps: analysis.isHttps,
        issues: analysis.issues,
        headers: {
          contentSecurityPolicy: Boolean(response.headers['content-security-policy']),
          strictTransportSecurity: Boolean(response.headers['strict-transport-security']),
          xFrameOptions: response.headers['x-frame-options'] || null,
          xContentTypeOptions: response.headers['x-content-type-options'] || null,
          referrerPolicy: response.headers['referrer-policy'] || null,
          poweredBy: response.headers['x-powered-by'] || null,
        },
        httpStatus: response.status,
      },
      errorMessage,
      logs,
      artifacts: [],
      executor: 'api-http',
      simulated: false,
      executorLabel: 'HTTP 安全响应头真实检查',
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : '安全基线检查失败';
    logs.push(makeLog('error', message));
    return {
      status: 'FAILED',
      durationMs: Date.now() - started,
      score: 0,
      metrics: { error: message },
      errorMessage: message,
      logs,
      artifacts: [],
      executor: 'api-http',
      simulated: false,
      executorLabel: 'HTTP 安全响应头真实检查',
    };
  }
}

export async function runWebPerformance(input: CaseExecutionInput): Promise<ExecutionOutput> {
  const started = Date.now();
  const logs: LogEntry[] = [];
  const allowLocal = getAllowLocal(input.app);
  const url = input.app.baseUrl;
  if (!url) {
    return {
      status: 'FAILED',
      durationMs: 0,
      score: 0,
      metrics: {},
      errorMessage: '应用未配置 baseUrl，无法执行性能采样',
      logs: [makeLog('error', '应用未配置 baseUrl')],
      artifacts: [],
      executor: 'web-http-fallback',
      simulated: false,
      executorLabel: 'Web HTTP 首屏性能采样',
    };
  }
  const thresholdMs = 3000;
  try {
    await assertSafeResolvedTarget(url, { allowLocal });
    logs.push(makeLog('info', `首屏 HTTP 采样：${url}（阈值 ${thresholdMs}ms，采样 1 次）`));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);
    const t0 = Date.now();
    const response = await fetch(url, { method: 'GET', signal: controller.signal, redirect: 'manual' });
    const text = await response.text();
    const durationMs = Date.now() - t0;
    clearTimeout(timer);
    const statusOk = response.status >= 200 && response.status < 400;
    const timeOk = durationMs <= thresholdMs;
    const passed = statusOk && timeOk;
    const errorMessage = !statusOk
      ? `页面返回 HTTP ${response.status}`
      : !timeOk
        ? `首屏文档加载 ${durationMs}ms 超过阈值 ${thresholdMs}ms`
        : undefined;
    logs.push(makeLog(passed ? 'success' : 'error', `采样完成：HTTP ${response.status}，总耗时 ${durationMs}ms，文档 ${Buffer.byteLength(text, 'utf8')} bytes`));
    return {
      status: passed ? 'PASSED' : 'FAILED',
      durationMs: Date.now() - started,
      score: passed ? 100 : !statusOk ? 30 : Math.max(35, Math.round((thresholdMs / durationMs) * 80)),
      metrics: {
        p95ResponseMs: durationMs,
        documentLoadMs: durationMs,
        thresholdMs,
        httpStatus: response.status,
        documentBytes: Buffer.byteLength(text, 'utf8'),
        samples: [durationMs],
        note: 'HTTP 文档加载采样；浏览器渲染耗时由 Playwright 功能/UI 检查采集',
      },
      errorMessage,
      logs,
      artifacts: [],
      executor: 'web-http-fallback',
      simulated: false,
      executorLabel: 'Web HTTP 首屏性能采样',
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : '性能采样失败';
    logs.push(makeLog('error', message));
    return {
      status: 'FAILED',
      durationMs: Date.now() - started,
      score: 0,
      metrics: { error: message },
      errorMessage: message,
      logs,
      artifacts: [],
      executor: 'web-http-fallback',
      simulated: false,
      executorLabel: 'Web HTTP 首屏性能采样',
    };
  }
}
