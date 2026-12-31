import { prisma } from '@/lib/db/prisma';
import { handle, list, getPagination } from '@/lib/api/http';
import { requirePlatformAdmin } from '@/lib/platform-admin';
import { serializeDataRequest } from '@/lib/privacy/data-request';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return handle(async () => {
    await requirePlatformAdmin(request);
    const { page, pageSize, skip, take, url } = getPagination(request, { page: 1, pageSize: 20 });
    const status = url.searchParams.get('status');
    const type = url.searchParams.get('type');
    const q = url.searchParams.get('q')?.trim();
    const where = {
      ...(status ? { status } : {}),
      ...(type ? { type } : {}),
      ...(q ? { OR: [{ requestNo: { contains: q } }, { user: { email: { contains: q } } }, { user: { name: { contains: q } } }] } : {}),
    };
    const [rows, total] = await Promise.all([
      prisma.dataRequest.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: { user: { select: { id: true, name: true, email: true, isActive: true } } },
      }),
      prisma.dataRequest.count({ where }),
    ]);
    return list(
      rows.map((item) => ({ ...serializeDataRequest(item), user: item.user })),
      total,
      page,
      pageSize,
    );
  });
}
