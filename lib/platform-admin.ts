import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { NextRequest } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { ApiError } from '@/lib/api/http';
import { SESSION_COOKIE } from '@/lib/config';
import { verifySessionToken } from '@/lib/auth/session';
import { assertSameOrigin } from '@/lib/auth/context';

export interface PlatformAdminContext {
  user: {
    id: string;
    email: string;
    name: string;
    isPlatformAdmin: boolean;
  };
  ip: string | null;
}

export function getRequestIp(request: Request): string | null {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0]?.trim() || null;
  const realIp = request.headers.get('x-real-ip');
  return realIp || null;
}

async function resolvePlatformAdmin(token: string | undefined): Promise<PlatformAdminContext | null> {
  if (!token) return null;
  const payload = await verifySessionToken(token);
  if (!payload) return null;
  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    select: { id: true, email: true, name: true, isPlatformAdmin: true, isActive: true },
  });
  if (!user || !user.isActive) return null;
  if (!user.isPlatformAdmin) return null;
  return {
    user: { id: user.id, email: user.email, name: user.name, isPlatformAdmin: user.isPlatformAdmin },
    ip: null,
  };
}

export async function getAdminContext(request: Request): Promise<PlatformAdminContext | null> {
  const cookieHeader = request.headers.get('cookie') || '';
  const match = cookieHeader
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`));
  const token = match ? decodeURIComponent(match.slice(SESSION_COOKIE.length + 1)) : undefined;
  return resolvePlatformAdmin(token);
}

export async function requirePlatformAdmin(request: NextRequest | Request, options: { write?: boolean } = {}): Promise<PlatformAdminContext> {
  const ctx = await getAdminContext(request);
  if (!ctx) {
    const anyAuth = request.headers.get('cookie')?.includes(SESSION_COOKIE);
    if (anyAuth) {
      throw new ApiError(403, 'FORBIDDEN', '需要平台管理员权限');
    }
    throw new ApiError(401, 'UNAUTHORIZED', '请先登录平台管理员账号');
  }
  if (options.write && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method.toUpperCase())) {
    assertSameOrigin(request);
  }
  return { ...ctx, ip: getRequestIp(request) };
}

export async function requirePagePlatformAdmin(): Promise<PlatformAdminContext> {
  const token = cookies().get(SESSION_COOKIE)?.value;
  const ctx = await resolvePlatformAdmin(token);
  if (!ctx) redirect('/login?next=/admin');
  return ctx;
}

export async function writeAdminAudit(input: {
  actorId?: string | null;
  actorEmail?: string | null;
  action: string;
  target: string;
  metadata?: Record<string, unknown>;
  ip?: string | null;
}) {
  try {
    await prisma.adminAuditLog.create({
      data: {
        actorId: input.actorId || null,
        actorEmail: input.actorEmail || null,
        action: input.action,
        target: input.target.slice(0, 160),
        metadataJson: JSON.stringify(input.metadata || {}).slice(0, 4000),
        ip: input.ip ? input.ip.slice(0, 80) : null,
      },
    });
  } catch (error) {
    console.error('[admin-audit] write failed', error);
  }
}
