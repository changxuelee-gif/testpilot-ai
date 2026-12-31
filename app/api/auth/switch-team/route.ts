import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, ok, notFound } from '@/lib/api/http';
import { requireAuth } from '@/lib/auth/context';
import { attachSessionCookie, signSessionToken } from '@/lib/auth/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const schema = z.object({ teamId: z.string().min(1) });

export async function POST(request: Request) {
  return handle(async () => {
    const auth = await requireAuth(request);
    const body = schema.parse(await request.json());
    const membership = await prisma.membership.findUnique({
      where: { teamId_userId: { teamId: body.teamId, userId: auth.user.id } },
      include: { team: true },
    });
    if (!membership) throw notFound('目标团队不存在或你不是该团队成员');

    const token = await signSessionToken({
      userId: auth.user.id,
      teamId: membership.teamId,
      email: auth.user.email,
      name: auth.user.name,
    });
    const response = ok({
      team: { id: membership.team.id, name: membership.team.name, slug: membership.team.slug },
      role: membership.role,
    });
    return attachSessionCookie(response, token);
  });
}
