import { NextResponse } from 'next/server';
import { getSystemHealth } from '@/lib/health';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const health = await getSystemHealth();
  return NextResponse.json(health, {
    status: health.db.ok ? 200 : 503,
    headers: { 'Cache-Control': 'no-store' },
  });
}
