import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, ok, tooMany } from '@/lib/api/http';
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit';
import { getAuthContext } from '@/lib/auth/context';
import { getPublicSiteConfig } from '@/lib/settings';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const schema = z.object({
  analytics: z.boolean(),
  necessary: z.boolean().optional().default(true),
});

export async function POST(request: Request) {
  return handle(async () => {
    const ip = getClientIp(request);
    const rate = await checkRateLimit(`consent:${ip}`, 30, 10 * 60 * 1000);
    if (!rate.allowed) throw tooMany('操作过于频繁，请稍后再试');
    const body = schema.parse(await request.json());
    const auth = await getAuthContext(request).catch(() => null);
    const site = await getPublicSiteConfig().catch(() => null);
    const userAgent = request.headers.get('user-agent')?.slice(0, 500) || null;
    await prisma.consentRecord.create({
      data: {
        userId: auth?.user.id || null,
        email: auth?.user.email || null,
        type: 'cookies',
        version: site?.privacyVersion || '1.0',
        granted: body.analytics,
        ip,
        userAgent,
      },
    });
    return ok({ saved: true, analytics: body.analytics });
  });
}
