import { prisma } from '@/lib/db/prisma';
import { handle, list, getPagination } from '@/lib/api/http';
import { requirePlatformAdmin } from '@/lib/platform-admin';
import { serializeOrder } from '@/lib/billing/serialize';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return handle(async () => {
    await requirePlatformAdmin(request);
    const { page, pageSize, skip, take, url } = getPagination(request, { page: 1, pageSize: 20 });
    const status = url.searchParams.get('status');
    const q = url.searchParams.get('q')?.trim();
    const where = {
      ...(status ? { status } : {}),
      ...(q
        ? {
            OR: [
              { orderNo: { contains: q } },
              { invoiceTitle: { contains: q } },
              { team: { name: { contains: q } } },
            ],
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      prisma.billingOrder.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: {
          plan: true,
          team: { select: { id: true, name: true, slug: true, plan: true, owner: { select: { name: true, email: true } } } },
          invoices: { orderBy: { createdAt: 'desc' } },
        },
      }),
      prisma.billingOrder.count({ where }),
    ]);
    const data = rows.map((order) => ({
      ...serializeOrder(order),
      team: order.team,
    }));
    return list(data, total, page, pageSize);
  });
}
