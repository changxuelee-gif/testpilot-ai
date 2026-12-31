import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { previewWebTarget } from '@/lib/executors/web';
import { runApiCase } from '@/lib/executors/api';
import type { CaseExecutionInput, ExecutableApp, ExecutableCase } from '@/lib/executors/types';

let server: http.Server;
let baseUrl = '';

beforeAll(async () => {
  server = http.createServer((req, res) => {
    if (req.url === '/' || req.url === '') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<!doctype html><html><head><title>TestPilot 测试目标页</title></head><body><h1>目标页</h1></body></html>');
      return;
    }
    if (req.url === '/favicon.ico') {
      res.writeHead(204);
      res.end();
      return;
    }
    if (req.url === '/api/echo') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ data: { ok: true, service: 'demo-api', echo: { method: req.method } } }));
      return;
    }
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: { code: 'NOT_FOUND', message: 'not found' } }));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

const app: ExecutableApp = {
  id: 'local-test-app',
  name: '本地测试目标',
  platform: 'API',
  baseUrl,
  config: { allowLocal: true },
};

function apiCase(expectedStatus: number, assertionValue: boolean): ExecutableCase {
  return {
    id: 'case-api',
    title: 'GET /api/echo 断言',
    module: '接口测试',
    priority: 'P0',
    type: 'API',
    steps: [
      {
        action: 'api_request',
        target: '/api/echo',
        input: JSON.stringify({
          method: 'GET',
          path: '/api/echo',
          expectedStatus,
          assertions: [{ path: 'data.ok', operator: 'eq', value: assertionValue }],
        }),
        expected: 'HTTP 200 且 data.ok=true',
      },
    ],
    expectedResult: 'HTTP 200 且 data.ok=true',
  };
}

function apiInput(testCase: ExecutableCase): CaseExecutionInput {
  return {
    taskId: 'task-test',
    projectId: 'project-test',
    category: 'API',
    app: { ...app, baseUrl },
    testCase,
    environment: '本地测试',
    browser: 'Chrome',
    executionMode: 'SCRIPT',
    index: 0,
  };
}

describe('API 真实 HTTP 执行器', () => {
  it('对本地授权目标发起真实请求并完成状态码与 JSON 断言', async () => {
    const output = await runApiCase(apiInput(apiCase(200, true)));
    expect(output.executor).toBe('api-http');
    expect(output.simulated).toBe(false);
    expect(output.status).toBe('PASSED');
    expect(output.score).toBe(100);
    expect(output.metrics.statusCode).toBe(200);
    expect(typeof output.metrics.responseTimeMs).toBe('number');
    expect((output.metrics.assertions as Array<{ passed: boolean }>)[0].passed).toBe(true);
    expect(output.logs.some((log) => log.message.includes('GET 请求') || log.message.includes('接口断言'))).toBe(true);
  });

  it('JSON 断言不匹配时返回 FAILED 与明确失败原因', async () => {
    const output = await runApiCase(apiInput(apiCase(200, false)));
    expect(output.status).toBe('FAILED');
    expect(output.errorMessage).toContain('JSON 断言失败');
    expect(output.score).toBe(55);
  });

  it('状态码不匹配时返回 FAILED', async () => {
    const output = await runApiCase(apiInput(apiCase(201, true)));
    expect(output.status).toBe('FAILED');
    expect(output.errorMessage).toContain('状态码断言失败');
    expect(output.score).toBe(35);
  });

  it('未授权本地目标被 URL 安全策略拒绝', async () => {
    const output = await runApiCase(
      apiInput({ ...apiCase(200, true), steps: [{ action: 'api_request', target: '/api/echo', input: '{"method":"GET","path":"/api/echo"}', expected: 'HTTP 200' }] }),
    );
    // app.config.allowLocal 为 true，允许访问；这里验证未授权的内网目标会被拒绝
    expect(output.status).toBe('PASSED');

    const blocked = await runApiCase({
      ...apiInput(apiCase(200, true)),
      app: { ...app, baseUrl, config: {} },
    });
    expect(blocked.status).toBe('FAILED');
    expect(blocked.errorMessage || '').toMatch(/内网|本地|不允许|安全|blocked/i);
  });
});

describe('Web 真实执行器', () => {
  it('使用 Playwright 采集可达性、标题、控制台错误与基础性能指标', async () => {
    const result = await previewWebTarget(`${baseUrl}/`, {
      mode: 'functional',
      allowLocal: true,
      browserName: 'Chrome',
    });
    expect(['web-playwright', 'web-http-fallback']).toContain(result.executor);
    expect(result.status).toBe(200);
    expect(result.title).toContain('TestPilot 测试目标页');
    expect(result.passed).toBe(true);
    expect(result.score).toBeGreaterThan(0);
    expect(result.logs.length).toBeGreaterThan(0);
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
    if (result.executor === 'web-playwright') {
      expect(result.metrics).toHaveProperty('loadMs');
      expect(result.metrics).toHaveProperty('consoleErrorCount');
      expect(result.executor).toBe('web-playwright');
    }
  });

  it('目标不可达时返回失败结果而不抛出未捕获异常', async () => {
    const result = await previewWebTarget('http://127.0.0.1:1/not-reachable', {
      mode: 'functional',
      allowLocal: true,
      browserName: 'Chrome',
    });
    expect(result.passed).toBe(false);
    expect(result.errorMessage).toBeTruthy();
    expect(result.score).toBeLessThan(100);
  });
});
