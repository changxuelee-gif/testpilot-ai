import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, ok, tooMany } from '@/lib/api/http';
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit';
import { createAuthToken } from '@/lib/auth/tokens';
import { sendTemplateEmail, appUrl, isRealEmailConfigured } from '@/lib/email/service';
import { getEnv } from '@/lib/config';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const schema = z.object({
  email: z.string().trim().toLowerCase().email('请输入有效的邮箱地址'),
});

export async function POST(request: Request) {
  return handle(async () => {
    const ip = getClientIp(request);
    const body = schema.parse(await request.json());
    const rate = await checkRateLimit(`forgot:${ip}:${body.email}`, 5, 10 * 60 * 1000);
    if (!rate.allowed) throw tooMany(`操作过于频繁，请 ${rate.retryAfterSeconds} 秒后再试`);

    const user = await prisma.user.findUnique({ where: { email: body.email } });
    const message = '如果该邮箱已注册，我们已发送重置密码邮件，请注意查收（30 分钟内有效）';
    if (!user || !user.isActive) {
      return ok({ message });
    }
    const { token } = await createAuthToken(user.id, 'PASSWORD_RESET', 30);
    const resetUrl = `${appUrl('/reset-password')}?token=${encodeURIComponent(token)}`;
    const realEmail = await isRealEmailConfigured().catch(() => false);
    await sendTemplateEmail('password_reset', user.email, { email: user.email, url: resetUrl }, { userId: user.id });
    return ok({
      message,
      ...(getEnv().NODE_ENV !== 'production' && !realEmail ? { devResetUrl: resetUrl } : {}),
    });
  });
}
