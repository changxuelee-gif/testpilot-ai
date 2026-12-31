import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, ok, ApiError, tooMany } from '@/lib/api/http';
import { hashPassword } from '@/lib/auth/password';
import { attachSessionCookie, signSessionToken } from '@/lib/auth/session';
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit';
import { writeAudit } from '@/lib/audit';
import { getCategorySettings, getPublicSiteConfig } from '@/lib/settings';
import { getEnv, getPlatformAdminEmails } from '@/lib/config';
import { initializeTeamSubscription } from '@/lib/billing/service';
import { createAuthToken } from '@/lib/auth/tokens';
import { sendTemplateEmail, appUrl, isRealEmailConfigured } from '@/lib/email/service';
import { logger } from '@/lib/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const registerSchema = z.object({
  name: z.string().trim().min(2, '姓名至少 2 个字符').max(40, '姓名最多 40 个字符'),
  email: z.string().trim().toLowerCase().email('请输入有效的邮箱地址').max(120),
  password: z
    .string()
    .min(8, '密码至少 8 位')
    .max(72, '密码最多 72 位')
    .regex(/[A-Za-z]/, '密码需包含字母')
    .regex(/\d/, '密码需包含数字'),
  teamName: z.string().trim().min(2, '团队名称至少 2 个字符').max(40).optional(),
  acceptTerms: z.boolean().optional().default(true),
});

function makeSlug(name: string) {
  const ascii = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const base = ascii.length >= 3 ? ascii.slice(0, 32) : 'team';
  return `${base}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function POST(request: Request) {
  return handle(async () => {
    const ip = getClientIp(request);
    const rate = await checkRateLimit(`register:${ip}`, 20, 10 * 60 * 1000);
    if (!rate.allowed) throw tooMany('注册操作过于频繁，请稍后再试');

    const authSettings = await getCategorySettings('auth');
    if (!authSettings.registrationEnabled) {
      throw new ApiError(403, 'REGISTRATION_CLOSED', '当前站点暂未开放自助注册，请联系平台管理员或销售');
    }

    const body = registerSchema.parse(await request.json());
    if (!body.acceptTerms) {
      throw new ApiError(400, 'TERMS_REQUIRED', '请阅读并同意服务条款与隐私政策后再注册');
    }
    if (body.password.length < authSettings.passwordMinLength) {
      throw new ApiError(400, 'WEAK_PASSWORD', `密码至少 ${authSettings.passwordMinLength} 位`);
    }
    const existing = await prisma.user.findUnique({ where: { email: body.email } });
    if (existing) throw new ApiError(409, 'EMAIL_TAKEN', '该邮箱已注册，请直接登录');

    const passwordHash = await hashPassword(body.password);
    const teamName = body.teamName?.trim() || `${body.name}的团队`;
    const isPlatformAdmin = getPlatformAdminEmails().includes(body.email);
    const requireVerify = authSettings.emailVerificationRequired;

    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: body.name,
          email: body.email,
          passwordHash,
          isPlatformAdmin,
          emailVerifiedAt: requireVerify ? null : new Date(),
        },
      });
      let slug = makeSlug(teamName);
      for (let i = 0; i < 5; i += 1) {
        const taken = await tx.team.findUnique({ where: { slug } });
        if (!taken) break;
        slug = makeSlug(teamName);
      }
      const team = await tx.team.create({
        data: {
          name: teamName,
          slug,
          plan: 'FREE',
          ownerId: user.id,
          memberships: { create: { userId: user.id, role: 'OWNER' } },
        },
      });
      return { user, team };
    });

    await initializeTeamSubscription(created.team.id, created.user.id).catch((error) => {
      logger.error('initialize subscription failed', { teamId: created.team.id, error: String(error) });
    });

    // 记录条款与隐私政策同意
    const site = await getPublicSiteConfig().catch(() => null);
    const userAgent = request.headers.get('user-agent')?.slice(0, 500) || null;
    await prisma.consentRecord.createMany({
      data: [
        { userId: created.user.id, email: created.user.email, type: 'terms', version: site?.termsVersion || '1.0', granted: true, ip, userAgent },
        { userId: created.user.id, email: created.user.email, type: 'privacy', version: site?.privacyVersion || '1.0', granted: true, ip, userAgent },
      ],
    }).catch(() => undefined);

    await writeAudit({
      teamId: created.team.id,
      actorId: created.user.id,
      action: 'team.created',
      target: `team:${created.team.id}`,
      metadata: { name: created.team.name, source: 'register' },
    });

    if (requireVerify) {
      const { token } = await createAuthToken(created.user.id, 'EMAIL_VERIFY', 24 * 60);
      const verifyUrl = `${appUrl('/verify-email')}?token=${encodeURIComponent(token)}`;
      const realEmail = await isRealEmailConfigured().catch(() => false);
      sendTemplateEmail('verify_email', created.user.email, { email: created.user.email, url: verifyUrl }).catch(() => undefined);
      return ok(
        {
          requiresVerification: true,
          email: created.user.email,
          message: '注册成功，请前往邮箱完成验证后登录',
          ...(getEnv().NODE_ENV !== 'production' && !realEmail ? { devVerifyUrl: verifyUrl } : {}),
        },
        201,
      );
    }

    const token = await signSessionToken({
      userId: created.user.id,
      teamId: created.team.id,
      email: created.user.email,
      name: created.user.name,
    });
    const response = ok(
      {
        user: { id: created.user.id, email: created.user.email, name: created.user.name, isPlatformAdmin: created.user.isPlatformAdmin },
        team: { id: created.team.id, name: created.team.name, slug: created.team.slug },
      },
      201,
    );
    return attachSessionCookie(response, token);
  });
}
