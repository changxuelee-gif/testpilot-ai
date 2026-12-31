import { prisma } from '@/lib/db/prisma';
import { handle, list, getPagination } from '@/lib/api/http';
import { requireAuth } from '@/lib/auth/context';
import { serializeInvoice } from '@/lib/billing/serialize';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return handle(async () => {
    const auth = await requireAuth(request);
    const { page, pageSize, skip, take } = getPagination(request, { page: 1, pageSize: 20 });
    const where = { order: { teamId: auth.teamId } };
    const [rows, total] = await Promise.all([
      prisma.invoice.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: { order: { select: { orderNo: true, planCode: true, billingCycle: true, currency: true } } },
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
