import crypto from 'crypto';
import { prisma } from '@/lib/db/prisma';

export type AuthTokenType = 'EMAIL_VERIFY' | 'PASSWORD_RESET';

function hashToken(token: string) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export async function createAuthToken(userId: string, type: AuthTokenType, ttlMinutes: number) {
  // 同一类型旧令牌失效
  await prisma.authToken.updateMany({
    where: { userId, type, usedAt: null },
    data: { usedAt: new Date() },
  });
  const raw = crypto.randomBytes(32).toString('base64url');
  await prisma.authToken.create({
    data: {
      userId,
      type,
      tokenHash: hashToken(raw),
      expiresAt: new Date(Date.now() + ttlMinutes * 60 * 1000),
    },
  });
  return { token: raw, expiresAt: new Date(Date.now() + ttlMinutes * 60 * 1000) };
}

export async function consumeAuthToken(raw: string, type: AuthTokenType) {
  if (!raw) return null;
  const record = await prisma.authToken.findUnique({ where: { tokenHash: hashToken(raw) } });
  if (!record || record.type !== type) return null;
  if (record.usedAt) return null;
  if (record.expiresAt.getTime() < Date.now()) return null;
  await prisma.authToken.update({ where: { id: record.id }, data: { usedAt: new Date() } });
  return record;
}

export async function peekAuthToken(raw: string, type: AuthTokenType) {
  if (!raw) return null;
  const record = await prisma.authToken.findUnique({ where: { tokenHash: hashToken(raw) } });
  if (!record || record.type !== type || record.usedAt || record.expiresAt.getTime() < Date.now()) return null;
  return record;
}
