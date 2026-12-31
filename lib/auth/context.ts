import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { NextRequest } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { ApiError, forbidden, unauthorized } from '@/lib/api/http';
import { SESSION_COOKIE, getEnv } from '@/lib/config';
import { normalizeRole, hasPermission, type Permission } from '@/lib/auth/rbac';
import type { Role } from '@/lib/constants';
import { readSessionCookie, verifySessionToken } from '@/lib/auth/session';

export interface AuthContext {
  user: {
    id: string;
    email: string;
    name: string;
    avatarUrl: string | null;
    isPlatformAdmin: boolean;
  };
  teamId: string;
  role: Role;
  team: {
    id: string;
    name: string;
    slug: string;
    plan: string;
    ownerId: string;
  };
  tokenTeamId: string;
}

async function resolveContext(token: string): Promise<AuthContext | null> {
  const payload = await verifySessionToken(token);
  if (!payload) return null;

  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    select: { id: true, email: true, name: true, avatarUrl: true, isPlatformAdmin: true, isActive: true },
  });
  if (!user || !user.isActive) return null;

  let membership = await prisma.membership.findUnique({
    where: { teamId_userId: { teamId: payload.teamId, userId: user.id } },
    include: { team: true },
  });

  // 会话中的团队已失效（被移除或团队被删除）时，回退到该用户最早加入的团队
  if (!membership) {
    membership = await prisma.membership.findFirst({
      where: { userId: user.id },
      include: { team: true },
      orderBy: { createdAt: 'asc' },
    });
  }
  if (!membership) return null;

  return {
    user: { id: user.id, email: user.email, name: user.name, avatarUrl: user.avatarUrl, isPlatformAdmin: user.isPlatformAdmin },
    teamId: membership.teamId,
    role: normalizeRole(membership.role),
    team: {
      id: membership.team.id,
      name: membership.team.name,
      slug: membership.team.slug,
      plan: membership.team.plan,
      ownerId: membership.team.ownerId,
    },
    tokenTeamId: payload.teamId,
  };
}

export async function getAuthContext(request: Request): Promise<AuthContext | null> {
  const token = readSessionCookie(request);
  if (!token) return null;
  return resolveContext(token);
}

const getPageAuthCached = cache(async (): Promise<AuthContext | null> => {
  const token = cookies().get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return resolveContext(token);
});

export async function getPageAuth(): Promise<AuthContext | null> {
  return getPageAuthCached();
}

export async function requirePageAuth(): Promise<AuthContext> {
  const auth = await getPageAuth();
  if (!auth) redirect('/login');
  return auth;
}

export async function requirePagePermission(permission: Permission): Promise<AuthContext> {
  const auth = await requirePageAuth();
  if (!hasPermission(auth.role, permission)) {
    throw new Error('FORBIDDEN_PAGE');
  }
  return auth;
}

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function assertSameOrigin(request: Request) {
  if (!MUTATING_METHODS.has(request.method.toUpperCase())) return;

  const secFetchSite = request.headers.get('sec-fetch-site');
  if (secFetchSite && secFetchSite === 'cross-site') {
    throw new ApiError(403, 'CSRF_BLOCKED', '已拦截跨站写请求');
  }

  const origin = request.headers.get('origin');
  if (!origin) return;

  const allowed = new Set<string>();
  try {
    allowed.add(new URL(getEnv().APP_URL).origin);
  } catch {
    // ignore invalid APP_URL
  }
  try {
    allowed.add(new URL(request.url).origin);
  } catch {
    // ignore
  }
  const host = request.headers.get('host');
  if (host) {
    allowed.add(`http://${host}`);
    allowed.add(`https://${host}`);
  }
  if (!allowed.has(origin)) {
    throw new ApiError(403, 'CSRF_BLOCKED', '请求来源校验失败');
  }
}

export interface AuthOptions {
  permission?: Permission;
  write?: boolean;
}

export async function requireAuth(request: NextRequest | Request, options: AuthOptions = {}): Promise<AuthContext> {
  const auth = await getAuthContext(request);
  if (!auth) throw unauthorized();
  if (MUTATING_METHODS.has(request.method.toUpperCase())) {
    assertSameOrigin(request);
  }
  if (options.permission && !hasPermission(auth.role, options.permission)) {
    throw forbidden(`当前角色（${auth.role}）无权执行此操作`);
  }
  if (options.write && !hasPermission(auth.role, 'asset.write')) {
    throw forbidden('只读角色不能执行写操作');
  }
  return auth;
}

export function requirePermission(auth: AuthContext, permission: Permission) {
  if (!hasPermission(auth.role, permission)) {
    throw forbidden(`当前角色（${auth.role}）无权执行此操作`);
  }
}

export async function getProjectForTeam(projectId: string, teamId: string) {
  const project = await prisma.project.findFirst({
    where: { id: projectId, teamId },
  });
  if (!project) throw new ApiError(404, 'NOT_FOUND', '项目不存在或不属于当前团队');
  return project;
}

export function parseTeamRoleList(role: string): Role[] {
  return [normalizeRole(role)];
}
