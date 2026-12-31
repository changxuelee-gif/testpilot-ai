import { prisma } from '@/lib/db/prisma';
import { handle, list } from '@/lib/api/http';
import { requireAuth } from '@/lib/auth/context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return handle(async () => {
    const auth = await requireAuth(request);
    const memberships = await prisma.membership.findMany({
      where: { userId: auth.user.id },
      include: {
        team: {
          select: {
            id: true,
            name: true,
            slug: true,
            plan: true,
            ownerId: true,
            _count: { select: { memberships: true, projects: true } },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
    const data = memberships.map((item) => ({
      teamId: item.teamId,
      role: item.role,
      team: {
        id: item.team.id,
        name: item.team.name,
        slug: item.team.slug,
        plan: item.team.plan,
        ownerId: item.team.ownerId,
        memberCount: item.team._count.memberships,
        projectCount: item.team._count.projects,
      },
    }));
    return list(data, data.length, 1, data.length || 1);
  });
}
