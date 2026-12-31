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
    const rate = await checkRateLimit(`verify-resend:${ip}:${body.email}`, 5, 10 * 60 * 1000);
    if (!rate.allowed) throw tooMany(`发送过于频繁，请 ${rate.retryAfterSeconds} 秒后再试`);
    const message = '如果该邮箱存在且未验证，我们已重新发送验证邮件';
    const user = await prisma.user.findUnique({ where: { email: body.email } });
    if (!user || !user.isActive || user.emailVerifiedAt) {
      return ok({ message });
    }
    const { token } = await createAuthToken(user.id, 'EMAIL_VERIFY', 24 * 60);
    const verifyUrl = `${appUrl('/verify-email')}?token=${encodeURIComponent(token)}`;
    const realEmail = await isRealEmailConfigured().catch(() => false);
    await sendTemplateEmail('verify_email', user.email, { email: user.email, url: verifyUrl }, { userId: user.id });
    return ok({
      message,
      ...(getEnv().NODE_ENV !== 'production' && !realEmail ? { devVerifyUrl: verifyUrl } : {}),
    });
  });
}
