'use client';

export class ApiClientError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(message: string, status: number, code: string, details?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function readPayload(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    throw new ApiClientError('服务返回了无法解析的数据', response.status, 'BAD_RESPONSE');
  }
}

/**
 * 统一客户端请求：
 * - `{ data }` 与 `{ data, total, page, pageSize }` 均原样/解包返回
 * - `{ error: { code, message, details } }` 抛出 ApiClientError
 */
export async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const isForm = typeof FormData !== 'undefined' && init?.body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(url, {
      credentials: 'same-origin',
      ...init,
      headers: {
        ...(init?.body && !isForm ? { 'Content-Type': 'application/json' } : {}),
        ...(init?.headers || {}),
      },
    });
  } catch {
    throw new ApiClientError('网络请求失败，请检查网络后重试', 0, 'NETWORK');
  }

  const payload = await readPayload(response);
  if (!response.ok) {
    const error = (payload as { error?: { code?: string; message?: string; details?: unknown } } | null)?.error;
    throw new ApiClientError(
      error?.message || `请求失败（HTTP ${response.status}）`,
      response.status,
      error?.code || 'REQUEST_FAILED',
      error?.details,
    );
  }
  if (payload && typeof payload === 'object') {
    const record = payload as Record<string, unknown>;
    if ('total' in record && 'data' in record) return payload as T;
    if ('data' in record) return record.data as T;
  }
  return payload as T;
}

export const apiGet = <T>(url: string) => apiFetch<T>(url);

export const apiSend = <T>(url: string, method: 'POST' | 'PATCH' | 'PUT' | 'DELETE', body?: unknown) =>
  apiFetch<T>(url, { method, body: body === undefined ? undefined : JSON.stringify(body) });

export interface ListResponse<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
}

export function errorMessage(error: unknown, fallback = '操作失败，请稍后重试'): string {
  if (error instanceof ApiClientError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}
