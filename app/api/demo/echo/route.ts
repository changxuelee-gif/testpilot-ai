import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function json(payload: unknown, status = 200) {
  return NextResponse.json(payload, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}

async function handle(request: Request) {
  const url = new URL(request.url);
  const scenario = url.searchParams.get('scenario');
  const method = request.method.toUpperCase();
  let body: unknown = null;
  if (method !== 'GET' && method !== 'HEAD') {
    const text = await request.text();
    if (text) {
      try {
        body = JSON.parse(text);
      } catch {
        body = text;
      }
    }
  }

  if (scenario === 'unauthorized' || scenario === '401') {
    return json({ ok: false, error: { code: 'UNAUTHORIZED', message: '未授权访问：缺少有效访问令牌' } }, 401);
  }
  if (scenario === 'forbidden') {
    return json({ ok: false, error: { code: 'FORBIDDEN', message: '无权访问该资源' } }, 403);
  }
  if (scenario === 'error' || scenario === '500') {
    return json({ ok: false, error: { code: 'INTERNAL_ERROR', message: '演示服务模拟内部错误' } }, 500);
  }
  if (scenario === 'slow') {
    await new Promise((resolve) => setTimeout(resolve, 1800));
  }

  if (method === 'POST') {
    const record = body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
    const productId = record ? record.productId : undefined;
    const quantity = record ? Number(record.quantity) : NaN;
    if (!record || typeof productId !== 'string' || !productId.trim() || !Number.isFinite(quantity) || quantity <= 0) {
      return json(
        {
          ok: false,
          error: {
            code: 'INVALID_ORDER',
            message: '缺少商品 ID 或数量不合法（quantity 必须为正整数）',
            field: !productId ? 'productId' : 'quantity',
          },
        },
        400,
      );
    }
    return json(
      {
        ok: true,
        data: {
          ok: true,
          service: 'order-api',
          orderId: `ORD-${Date.now().toString(36).toUpperCase()}`,
          productId,
          quantity: Math.floor(quantity),
          status: 'CREATED',
        },
        echo: { method, query: Object.fromEntries(url.searchParams.entries()), body },
      },
      201,
    );
  }

  return json({
    ok: true,
    data: {
      ok: true,
      service: 'order-api',
      version: '1.0.0',
      timestamp: new Date().toISOString(),
      orders: [
        { id: 'ORD-1001', amount: 299, status: 'PAID' },
        { id: 'ORD-1002', amount: 129, status: 'PENDING' },
      ],
    },
    echo: { method, query: Object.fromEntries(url.searchParams.entries()), body },
  });
}

export async function GET(request: Request) {
  return handle(request);
}

export async function POST(request: Request) {
  return handle(request);
}
