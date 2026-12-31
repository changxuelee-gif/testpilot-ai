import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, ok, ApiError, tooMany } from '@/lib/api/http';
import { verifyPassword } from '@/lib/auth/password';
import { attachSessionCookie, signSessionToken } from '@/lib/auth/session';
import { checkRateLimit, getClientIp, resetRateLimit } from '@/lib/security/rate-limit';
import { getCategorySettings, getPublicSiteConfig } from '@/lib/settings';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('请输入有效的邮箱地址'),
  password: z.string().min(1, '请输入密码'),
});

export async function POST(request: Request) {
  return handle(async () => {
    const ip = getClientIp(request);
    const body = loginSchema.parse(await request.json());
    const rateKey = `login:${ip}:${body.email}`;
    const rate = await checkRateLimit(rateKey, 10, 10 * 60 * 1000);
    if (!rate.allowed) {
      throw tooMany(`登录尝试过于频繁，请 ${rate.retryAfterSeconds} 秒后再试`);
    }

    const user = await prisma.user.findUnique({
      where: { email: body.email },
      include: {
        memberships: { include: { team: true }, orderBy: { createdAt: 'asc' } },
      },
    });
    const passwordOk = user ? await verifyPassword(body.password, user.passwordHash) : false;
    if (!user || !passwordOk) {
      throw new ApiError(401, 'INVALID_CREDENTIALS', '邮箱或密码错误，请检查后重试');
    }
    if (!user.isActive) {
      throw new ApiError(403, 'ACCOUNT_DISABLED', '账号已被平台停用，如有疑问请提交客服工单');
    }
    const authSettings = await getCategorySettings('auth').catch(() => null);
    if (authSettings?.emailVerificationRequired && !user.emailVerifiedAt) {
      const site = await getPublicSiteConfig().catch(() => null);
      throw new ApiError(403, 'EMAIL_NOT_VERIFIED', `请先验证邮箱 ${user.email} 后再登录（可在登录页重新发送验证邮件）`, {
        email: user.email,
        termsVersion: site?.termsVersion,
      });
    }
    const membership = user.memberships[0];
    if (!membership) {
      throw new ApiError(403, 'NO_TEAM', '该账号尚未加入任何团队，请联系管理员');
    }

    await resetRateLimit(rateKey);
    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } }).catch(() => undefined);
    const token = await signSessionToken({
      userId: user.id,
      teamId: membership.teamId,
      email: user.email,
      name: user.name,
    });
    const response = ok({
      user: { id: user.id, email: user.email, name: user.name, isPlatformAdmin: user.isPlatformAdmin },
      team: { id: membership.team.id, name: membership.team.name, slug: membership.team.slug },
      role: membership.role,
    });
    return attachSessionCookie(response, token);
  });
}
