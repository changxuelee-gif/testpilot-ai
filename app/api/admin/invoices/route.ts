import { prisma } from '@/lib/db/prisma';
import { handle, list, getPagination } from '@/lib/api/http';
import { requirePlatformAdmin } from '@/lib/platform-admin';
import { serializeInvoice } from '@/lib/billing/serialize';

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
        ? { OR: [{ invoiceNo: { contains: q } }, { title: { contains: q } }, { email: { contains: q } }, { order: { orderNo: { contains: q } } }] }
        : {}),
    };
    const [rows, total] = await Promise.all([
      prisma.invoice.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: {
          order: {
            select: {
              orderNo: true,
              planCode: true,
              billingCycle: true,
              currency: true,
              teamId: true,
              team: { select: { id: true, name: true } },
            },
          },
        },
      }),
      prisma.invoice.count({ where }),
    ]);
    const data = rows.map((invoice) => {
      const { order, ...rest } = invoice;
      return { ...serializeInvoice(rest), order };
    });
    return list(data, total, page, pageSize);
  });
}
