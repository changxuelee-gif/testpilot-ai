import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateCases } from '@/lib/ai/generator';
import { generateCasesFromOpenApi, summarizeOpenApi } from '@/lib/ai/openapi';
import { resetEnvCache } from '@/lib/config';
import type { GenerationResult } from '@/lib/ai/types';

const OPENAPI_DOC = JSON.stringify({
  openapi: '3.0.3',
  info: { title: '商城订单服务', version: '1.2.0' },
  paths: {
    '/api/orders': {
      get: {
        summary: '查询订单列表',
        parameters: [{ name: 'page', in: 'query', required: false, schema: { type: 'integer' } }],
        responses: { '200': { description: '成功', content: { 'application/json': { schema: { type: 'object', properties: { id: { type: 'string' } } } } } } },
      },
      post: {
        summary: '创建订单',
        requestBody: { content: { 'application/json': { schema: { type: 'object', required: ['skuId', 'quantity'], properties: { skuId: { type: 'string' }, quantity: { type: 'integer' } } } } } },
        responses: { '201': { description: '已创建' } },
      },
    },
    '/api/orders/{id}': {
      get: { summary: '订单详情', responses: { '200': { description: '成功' } } },
      delete: { summary: '取消订单', responses: { '204': { description: '已取消' } } },
    },
  },
});

const REQUIREMENT = `# 云享商城订单需求
1. 用户登录：输入手机号和密码登录，密码错误 5 次锁定账号。
2. 商品搜索：支持按关键词搜索商品，空关键词提示"请输入关键词"。
3. 加入购物车：选择规格与数量后加入购物车，库存不足时提示。
4. 提交订单：填写收货地址并提交订单，金额计算正确。
5. 订单支付：支持微信与支付宝支付，支付失败可重试。
6. 订单列表：分页展示历史订单，支持按状态筛选。
7. 权限校验：普通用户不能查看他人订单，接口返回 403。
8. 性能要求：商品列表首屏加载时间小于 2 秒。`;

function assertStructuredCases(result: GenerationResult) {
  expect(result.cases.length).toBeGreaterThanOrEqual(5);
  for (const item of result.cases) {
    expect(item.title.length).toBeGreaterThan(2);
    expect(item.module.length).toBeGreaterThan(0);
    expect(['P0', 'P1', 'P2']).toContain(item.priority);
    expect(['FUNCTIONAL', 'API', 'UI', 'PERFORMANCE', 'SECURITY', 'REGRESSION']).toContain(item.type);
    expect(Array.isArray(item.steps)).toBe(true);
    expect(item.steps.length).toBeGreaterThan(0);
    expect(item.expectedResult.length).toBeGreaterThan(0);
    for (const step of item.steps) {
      expect(step).toHaveProperty('action');
      expect(step).toHaveProperty('target');
      expect(step).toHaveProperty('input');
      expect(step).toHaveProperty('expected');
    }
    expect(Array.isArray(item.tags)).toBe(true);
  }
}

describe('AI 用例生成器', () => {
  const originalKey = process.env.OPENAI_API_KEY;
  const originalBase = process.env.OPENAI_BASE_URL;

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = originalKey;
    if (originalBase === undefined) delete process.env.OPENAI_BASE_URL;
    else process.env.OPENAI_BASE_URL = originalBase;
    resetEnvCache();
  });

  it('依据需求文本生成不少于 5 条结构化用例（本地规则引擎）', async () => {
    const result = await generateCases({ sourceType: 'REQUIREMENT', content: REQUIREMENT, appName: '云享商城', appPlatform: 'WEB' });
    expect(result.provider).toBe('rule');
    assertStructuredCases(result);
    expect(result.cases.length).toBeGreaterThanOrEqual(8);
    // 应识别出权限/安全与性能相关用例
    expect(result.cases.some((item) => item.type === 'SECURITY' || /权限|越权|未授权/.test(item.title))).toBe(true);
  });

  it('URL 来源生成页面可达性、错误与性能检查草案', async () => {
    const result = await generateCases({
      sourceType: 'URL',
      content: 'https://example.com/products',
      appName: '商城站点',
      baseUrl: 'https://example.com/products',
    });
    expect(result.provider).toBe('rule');
    assertStructuredCases(result);
    expect(result.cases.some((item) => item.steps.some((step) => step.action === 'web_visit'))).toBe(true);
  });

  it('解析 OpenAPI 摘要与接口用例', async () => {
    const summary = summarizeOpenApi(OPENAPI_DOC);
    expect(summary.title).toBe('商城订单服务');
    expect(summary.pathCount).toBe(2);
    expect(summary.operationCount).toBe(4);
    expect(summary.operations.some((op) => op.method === 'POST' && op.path === '/api/orders')).toBe(true);

    const fromOpenApi = generateCasesFromOpenApi(OPENAPI_DOC);
    expect(fromOpenApi.length).toBeGreaterThanOrEqual(5);
    expect(fromOpenApi.some((item) => item.type === 'API')).toBe(true);
    expect(
      fromOpenApi.some((item) => item.steps.some((step) => step.action === 'api_request')),
    ).toBe(true);

    const result = await generateCases({ sourceType: 'OPENAPI', content: OPENAPI_DOC, appName: '订单服务', appPlatform: 'API' });
    assertStructuredCases(result);
    expect(result.cases.some((item) => item.type === 'API' || item.type === 'SECURITY')).toBe(true);
  });

  it('内置示例来源在未提供内容时可自动补充示例需求', async () => {
    const result = await generateCases({ sourceType: 'EXAMPLE', content: '', appName: '示例应用', appPlatform: 'WEB' });
    assertStructuredCases(result);
  });

  it('配置 OPENAI_API_KEY 且调用成功时标识 openai 来源', async () => {
    process.env.OPENAI_API_KEY = 'test-key';
    process.env.OPENAI_BASE_URL = 'https://llm.example.test/v1';
    resetEnvCache();
    const cases = Array.from({ length: 5 }, (_, index) => ({
      title: `LLM 生成用例 ${index + 1}`,
      module: '核心流程',
      priority: 'P1',
      type: 'FUNCTIONAL',
      expectedResult: '流程符合预期',
      tags: ['llm'],
      steps: [{ action: 'open_page', target: '/', input: '打开首页', expected: '页面加载成功' }],
    }));
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ cases }) } }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const result = await generateCases({ sourceType: 'REQUIREMENT', content: REQUIREMENT });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls[0][0]).toBe('https://llm.example.test/v1/chat/completions');
    expect(result.provider).toBe('openai');
    expect(result.model).toBeTruthy();
    expect(result.cases).toHaveLength(5);
    expect(result.cases[0].title).toBe('LLM 生成用例 1');
  });

  it('LLM 调用失败时自动回退本地规则并明确标识 fallbackReason', async () => {
    process.env.OPENAI_API_KEY = 'test-key';
    process.env.OPENAI_BASE_URL = 'https://llm.example.test/v1';
    resetEnvCache();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('upstream error', { status: 502 }));

    const result = await generateCases({ sourceType: 'REQUIREMENT', content: REQUIREMENT });
    expect(result.provider).toBe('rule');
    expect(result.providerLabel).toContain('回退');
    expect(result.fallbackReason).toContain('502');
    assertStructuredCases(result);
  });
});
