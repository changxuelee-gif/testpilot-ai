import { prisma } from '@/lib/db/prisma';
import { handle, ok, unauthorized } from '@/lib/api/http';
import { getAuthContext } from '@/lib/auth/context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return handle(async () => {
    const auth = await getAuthContext(request);
    if (!auth) throw unauthorized();
    const memberships = await prisma.membership.findMany({
      where: { userId: auth.user.id },
      include: { team: { select: { id: true, name: true, slug: true, plan: true, ownerId: true } } },
      orderBy: { createdAt: 'asc' },
    });
    return ok({
      user: auth.user,
      currentTeam: auth.team,
      role: auth.role,
      memberships: memberships.map((item) => ({
        teamId: item.teamId,
        role: item.role,
        team: item.team,
      })),
    });
  });
}
