import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { getEnv } from '@/lib/config';
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const limit = await checkRateLimit(`demo-webhook:${getClientIp(request)}`, 120, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, error: { code: 'RATE_LIMITED', message: '演示 Webhook 请求过于频繁' } },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds), 'Cache-Control': 'no-store' } },
    );
  }
  const url = new URL(request.url);
  if (url.searchParams.get('fail') === '1') {
    return NextResponse.json(
      { ok: false, error: { code: 'DEMO_FAILURE', message: '演示接收端按 ?fail=1 返回失败' } },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
  let payload: Record<string, unknown> = {};
  try {
    const text = await request.text();
    if (text) {
      const parsed = JSON.parse(text) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) payload = parsed as Record<string, unknown>;
    }
  } catch {
    payload = {};
  }
  const key = `DEMO-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const externalUrl = `${getEnv().APP_URL.replace(/\/$/, '')}/api/demo/webhook?key=${key}`;
  return NextResponse.json(
    {
      ok: true,
      key,
      url: externalUrl,
      received: {
        event: typeof payload.event === 'string' ? payload.event : null,
        title: typeof (payload.defect as Record<string, unknown> | undefined)?.title === 'string'
          ? (payload.defect as Record<string, unknown>).title
          : typeof payload.title === 'string'
            ? payload.title
            : null,
      },
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  );
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  return NextResponse.json(
    { ok: true, message: 'TestPilot 演示 Webhook 接收端：请使用 POST 发送 JSON 负载', key: url.searchParams.get('key') || null },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
