import { NextResponse } from 'next/server';
import { getEnv } from '@/lib/config';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const server = getEnv().APP_URL.replace(/\/$/, '');
  const spec = {
    openapi: '3.0.3',
    info: {
      title: 'TestPilot 订单演示 API',
      version: '1.0.0',
      description: '本地演示接口，支持正常响应、未授权访问与缺参校验场景，用于验证 API 真实 HTTP 断言。',
    },
    servers: [{ url: server }],
    paths: {
      '/api/demo/echo': {
        get: {
          summary: '查询订单示例数据',
          description: '返回 data.ok、data.service 与订单列表；可附加 scenario=unauthorized 返回 401。',
          parameters: [
            { name: 'scenario', in: 'query', required: false, schema: { type: 'string', enum: ['unauthorized', 'forbidden', 'error', 'slow'] } },
          ],
          responses: {
            '200': {
              description: '成功响应',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      ok: { type: 'boolean' },
                      data: {
                        type: 'object',
                        properties: {
                          ok: { type: 'boolean' },
                          service: { type: 'string' },
                          orders: { type: 'array', items: { type: 'object' } },
                        },
                      },
                    },
                  },
                  example: { ok: true, data: { ok: true, service: 'order-api', orders: [{ id: 'ORD-1001', amount: 299, status: 'PAID' }] } },
                },
              },
            },
            '401': { description: '未授权访问' },
          },
        },
        post: {
          summary: '创建订单（缺参校验）',
          description: 'productId 必填且 quantity 必须为正整数，否则返回 400 INVALID_ORDER。',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['productId', 'quantity'],
                  properties: { productId: { type: 'string' }, quantity: { type: 'integer', minimum: 1 } },
                },
              },
            },
          },
          responses: {
            '201': { description: '创建成功' },
            '400': {
              description: '参数不合法',
              content: {
                'application/json': {
                  schema: { type: 'object', properties: { error: { type: 'object', properties: { code: { type: 'string' }, message: { type: 'string' } } } } },
                  example: { ok: false, error: { code: 'INVALID_ORDER', message: '缺少商品 ID 或数量不合法' } },
                },
              },
            },
          },
        },
      },
      '/api/demo/echo?scenario=unauthorized': {
        get: {
          summary: '订单接口未授权访问场景',
          description: '不带令牌访问返回 HTTP 401，且响应不含业务数据。',
          responses: { '401': { description: '未授权' } },
        },
      },
    },
  };
  return NextResponse.json(spec, {
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}
