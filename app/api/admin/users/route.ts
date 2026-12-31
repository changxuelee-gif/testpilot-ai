import { prisma } from '@/lib/db/prisma';
import { handle, list, getPagination } from '@/lib/api/http';
import { requirePlatformAdmin } from '@/lib/platform-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return handle(async () => {
    await requirePlatformAdmin(request);
    const { page, pageSize, skip, take, url } = getPagination(request, { page: 1, pageSize: 20 });
    const q = url.searchParams.get('q')?.trim();
    const where = q
      ? { OR: [{ email: { contains: q } }, { name: { contains: q } }] }
      : {};
    const [rows, total] = await Promise.all([
      prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        select: {
          id: true,
          name: true,
          email: true,
          isActive: true,
          isPlatformAdmin: true,
          emailVerifiedAt: true,
          lastLoginAt: true,
          createdAt: true,
          memberships: {
            select: { role: true, team: { select: { id: true, name: true, plan: true } } },
          },
        },
      }),
      prisma.user.count({ where }),
    ]);
    const data = rows.map((user) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      isActive: user.isActive,
      isPlatformAdmin: user.isPlatformAdmin,
      emailVerified: Boolean(user.emailVerifiedAt),
      lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
      createdAt: user.createdAt.toISOString(),
      memberships: user.memberships.map((m) => ({ role: m.role, team: m.team })),
    }));
    return list(data, total, page, pageSize);
  });
}
