import { SignJWT, jwtVerify } from 'jose';
import type { NextResponse } from 'next/server';
import { SESSION_COOKIE, SESSION_TTL_SECONDS, getEnv } from '@/lib/config';

export interface SessionTokenPayload {
  userId: string;
  teamId: string;
  email: string;
  name: string;
}

function secretKey() {
  return new TextEncoder().encode(getEnv().AUTH_SECRET);
}

export async function signSessionToken(payload: SessionTokenPayload): Promise<string> {
  return new SignJWT({
    teamId: payload.teamId,
    email: payload.email,
    name: payload.name,
  })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(payload.userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(secretKey());
}

export async function verifySessionToken(token: string): Promise<SessionTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ['HS256'] });
    if (!payload.sub || typeof payload.teamId !== 'string') return null;
    return {
      userId: payload.sub,
      teamId: payload.teamId,
      email: typeof payload.email === 'string' ? payload.email : '',
      name: typeof payload.name === 'string' ? payload.name : '',
    };
  } catch {
    return null;
  }
}

export function readCookieFromHeader(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) return decodeURIComponent(part.slice(idx + 1).trim());
  }
  return null;
}

export function readSessionCookie(request: Request): string | null {
  return readCookieFromHeader(request.headers.get('cookie'), SESSION_COOKIE);
}

export function attachSessionCookie(response: NextResponse, token: string) {
  response.cookies.set({
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: 'lax',
    secure: getEnv().APP_URL.startsWith('https://'),
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });
  return response;
}

export function clearSessionCookie(response: NextResponse) {
  response.cookies.set({
    name: SESSION_COOKIE,
    value: '',
    httpOnly: true,
    sameSite: 'lax',
    secure: getEnv().APP_URL.startsWith('https://'),
    path: '/',
    maxAge: 0,
  });
  return response;
}
