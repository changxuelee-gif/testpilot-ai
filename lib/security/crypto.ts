import crypto from 'crypto';
import { getEnv } from '@/lib/config';

function deriveKey(context: string): Buffer {
  return crypto.createHash('sha256').update(`${getEnv().AUTH_SECRET}:${context}`).digest();
}

export function encryptJson(value: unknown, context = 'integrations'): string {
  const key = deriveKey(context);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(value ?? {}), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function decryptJson<T = Record<string, unknown>>(token: string, context = 'integrations'): T {
  if (!token || !token.startsWith('v1.')) return {} as T;
  try {
    const [, ivPart, tagPart, dataPart] = token.split('.');
    const key = deriveKey(context);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivPart, 'base64url'));
    decipher.setAuthTag(Buffer.from(tagPart, 'base64url'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataPart, 'base64url')),
      decipher.final(),
    ]);
    return JSON.parse(decrypted.toString('utf8')) as T;
  } catch {
    return {} as T;
  }
}

export function maskSecret(value: string | undefined | null): string {
  if (!value) return '';
  if (value.length <= 8) return '••••••';
  return `${value.slice(0, 4)}••••••${value.slice(-4)}`;
}

export function generateProjectToken(): string {
  return `tp_live_${crypto.randomBytes(24).toString('base64url')}`;
}

export function tokenPrefix(token: string): string {
  return token.slice(0, 12);
}

export function generateShareToken(): string {
  return crypto.randomBytes(20).toString('base64url');
}

export function generateTempPassword(): string {
  return `Tp-${crypto.randomBytes(6).toString('base64url')}!9`;
}

export function timingSafeEqualString(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

/** 解析通用 Webhook 签名头（HmacSHA256），用于文档与测试 */
export function signWebhookPayload(payload: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}
