import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, ok, ApiError, tooMany } from '@/lib/api/http';
import { consumeAuthToken } from '@/lib/auth/tokens';
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const schema = z.object({ token: z.string().min(10, '验证链接无效') });

export async function POST(request: Request) {
  return handle(async () => {
    const ip = getClientIp(request);
    const rate = await checkRateLimit(`verify:${ip}`, 20, 10 * 60 * 1000);
    if (!rate.allowed) throw tooMany('操作过于频繁，请稍后再试');
    const body = schema.parse(await request.json());
    const record = await consumeAuthToken(body.token, 'EMAIL_VERIFY');
    if (!record) throw new ApiError(400, 'INVALID_TOKEN', '验证链接无效或已过期，请重新发送验证邮件');
    const user = await prisma.user.update({
      where: { id: record.userId },
      data: { emailVerifiedAt: new Date() },
      select: { id: true, email: true, name: true },
    });
    return ok({ verified: true, email: user.email, name: user.name });
  });
}
