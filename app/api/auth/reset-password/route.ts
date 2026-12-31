import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, ok, ApiError, tooMany } from '@/lib/api/http';
import { hashPassword } from '@/lib/auth/password';
import { consumeAuthToken } from '@/lib/auth/tokens';
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit';
import { getCategorySettings } from '@/lib/settings';
import { writeAudit } from '@/lib/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const schema = z.object({
  token: z.string().min(10, '重置链接无效'),
  password: z
    .string()
    .min(8, '密码至少 8 位')
    .max(72, '密码最多 72 位')
    .regex(/[A-Za-z]/, '密码需包含字母')
    .regex(/\d/, '密码需包含数字'),
});

export async function POST(request: Request) {
  return handle(async () => {
    const ip = getClientIp(request);
    const rate = await checkRateLimit(`reset:${ip}`, 10, 10 * 60 * 1000);
    if (!rate.allowed) throw tooMany('操作过于频繁，请稍后再试');

    const body = schema.parse(await request.json());
    const authSettings = await getCategorySettings('auth');
    if (body.password.length < authSettings.passwordMinLength) {
      throw new ApiError(400, 'WEAK_PASSWORD', `密码至少 ${authSettings.passwordMinLength} 位`);
    }
    const record = await consumeAuthToken(body.token, 'PASSWORD_RESET');
    if (!record) throw new ApiError(400, 'INVALID_TOKEN', '重置链接无效或已过期，请重新申请');
    const passwordHash = await hashPassword(body.password);
    const user = await prisma.user.update({
      where: { id: record.userId },
      data: { passwordHash },
      select: { id: true, email: true },
    });
    const membership = await prisma.membership.findFirst({ where: { userId: user.id }, orderBy: { createdAt: 'asc' } });
    if (membership) {
      await writeAudit({
        teamId: membership.teamId,
        actorId: user.id,
        action: 'user.password_reset',
        target: `user:${user.id}`,
        metadata: { method: 'email_token' },
      });
    }
    return ok({ message: '密码已重置，请使用新密码登录' });
  });
}
