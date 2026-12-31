import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (message: string, details?: unknown) =>
  new ApiError(400, 'BAD_REQUEST', message, details);
export const unauthorized = (message = '请先登录') => new ApiError(401, 'UNAUTHORIZED', message);
export const forbidden = (message = '当前角色无权执行此操作', details?: unknown) =>
  new ApiError(403, 'FORBIDDEN', message, details);
export const notFound = (message = '资源不存在或无权访问') => new ApiError(404, 'NOT_FOUND', message);
export const conflict = (message: string, details?: unknown) => new ApiError(409, 'CONFLICT', message, details);
export const tooMany = (message = '操作过于频繁，请稍后再试') => new ApiError(429, 'RATE_LIMITED', message);

const NO_STORE = {
  'Cache-Control': 'no-store, max-age=0',
  'X-Content-Type-Options': 'nosniff',
};

export function ok<T>(data: T, status = 200, headers?: Record<string, string>) {
  return NextResponse.json({ data }, { status, headers: { ...NO_STORE, ...headers } });
}

export function list<T>(data: T[], total: number, page: number, pageSize: number) {
  return NextResponse.json(
    { data, total, page, pageSize },
    { status: 200, headers: NO_STORE },
  );
}

export function errorResponse(error: unknown) {
  if (error instanceof ApiError) {
    return NextResponse.json(
      {
        error: {
          code: error.code,
          message: error.message,
          ...(error.details !== undefined ? { details: error.details } : {}),
        },
      },
      { status: error.status, headers: NO_STORE },
    );
  }
  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        error: {
          code: 'VALIDATION_ERROR',
          message: '提交的数据不合法',
          details: error.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
          })),
        },
      },
      { status: 400, headers: NO_STORE },
    );
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      return NextResponse.json(
        { error: { code: 'CONFLICT', message: '数据已存在，请检查唯一字段' } },
        { status: 409, headers: NO_STORE },
      );
    }
    if (error.code === 'P2025') {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: '资源不存在或已被删除' } },
        { status: 404, headers: NO_STORE },
      );
    }
  }
  console.error('[api] unhandled error', error);
  return NextResponse.json(
    { error: { code: 'INTERNAL_ERROR', message: '服务暂时不可用，请稍后重试' } },
    { status: 500, headers: NO_STORE },
  );
}

export async function handle<T>(fn: () => Promise<T | Response>): Promise<Response> {
  try {
    const result = await fn();
    if (result instanceof Response) return result;
    return ok(result);
  } catch (error) {
    return errorResponse(error);
  }
}

export function getPagination(request: Request, defaults = { page: 1, pageSize: 20 }) {
  const url = new URL(request.url);
  const page = Math.max(1, Number(url.searchParams.get('page') || defaults.page) || defaults.page);
  const rawSize = Number(url.searchParams.get('pageSize') || defaults.pageSize) || defaults.pageSize;
  const pageSize = Math.min(100, Math.max(1, rawSize));
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize, url };
}

export function parseJson<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function toJson(value: unknown): string {
  return JSON.stringify(value ?? null);
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}
