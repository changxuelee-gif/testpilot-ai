import { prisma } from '@/lib/db/prisma';
import { handle, list, getPagination } from '@/lib/api/http';
import { requirePlatformAdmin } from '@/lib/platform-admin';
import { serializeSubscription } from '@/lib/billing/serialize';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return handle(async () => {
    await requirePlatformAdmin(request);
    const { page, pageSize, skip, take, url } = getPagination(request, { page: 1, pageSize: 20 });
    const q = url.searchParams.get('q')?.trim();
    const where = q ? { OR: [{ name: { contains: q } }, { slug: { contains: q } }] } : {};
    const [rows, total] = await Promise.all([
      prisma.team.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: {
          owner: { select: { id: true, name: true, email: true } },
          _count: { select: { memberships: true, projects: true } },
          subscriptions: { orderBy: { createdAt: 'desc' }, take: 1, include: { plan: true } },
        },
      }),
      prisma.team.count({ where }),
    ]);
    const data = rows.map((team) => ({
      id: team.id,
      name: team.name,
      slug: team.slug,
      plan: team.plan,
      owner: team.owner,
      memberCount: team._count.memberships,
      projectCount: team._count.projects,
      subscription: serializeSubscription(team.subscriptions[0] || null),
      createdAt: team.createdAt.toISOString(),
    }));
    return list(data, total, page, pageSize);
  });
}
