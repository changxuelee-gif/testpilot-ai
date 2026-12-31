import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, ok, list, getPagination } from '@/lib/api/http';
import { requireAuth } from '@/lib/auth/context';
import { assertBillingRole } from '@/lib/billing/access';
import { createBillingOrder } from '@/lib/billing/service';
import { serializeOrder } from '@/lib/billing/serialize';
import { writeAudit } from '@/lib/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return handle(async () => {
    const auth = await requireAuth(request);
    const { page, pageSize, skip, take } = getPagination(request, { page: 1, pageSize: 20 });
    const where = { teamId: auth.teamId };
    const [rows, total] = await Promise.all([
      prisma.billingOrder.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: { plan: true, invoices: { orderBy: { createdAt: 'desc' } } },
      }),
      prisma.billingOrder.count({ where }),
    ]);
    return list(rows.map((order) => serializeOrder(order)), total, page, pageSize);
  });
}

const orderSchema = z.object({
  planCode: z.string().trim().min(1, '请选择套餐').max(40),
  billingCycle: z.enum(['MONTHLY', 'YEARLY']).default('MONTHLY'),
  invoiceTitle: z.string().trim().max(200).optional(),
  invoiceTaxNo: z.string().trim().max(80).optional(),
  invoiceEmail: z.union([z.string().trim().email('请输入有效的发票接收邮箱'), z.literal('')]).optional(),
  remark: z.string().trim().max(500).optional(),
});

export async function POST(request: Request) {
  return handle(async () => {
    const auth = await requireAuth(request);
    assertBillingRole(auth.role);
    const body = orderSchema.parse(await request.json());
    const result = await createBillingOrder(auth.teamId, auth.user.id, {
      planCode: body.planCode,
      billingCycle: body.billingCycle,
      invoiceTitle: body.invoiceTitle || undefined,
      invoiceTaxNo: body.invoiceTaxNo || undefined,
      invoiceEmail: body.invoiceEmail || undefined,
      remark: body.remark || undefined,
    });
    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: result.freeSwitch ? 'billing.plan_switched_free' : 'billing.order_created',
      target: result.order ? `order:${result.order.id}` : `team:${auth.teamId}`,
      metadata: { planCode: body.planCode, billingCycle: body.billingCycle },
    });
    if (result.freeSwitch) {
      return ok({ freeSwitch: true, order: null });
    }
    return ok({ freeSwitch: false, order: serializeOrder(result.order) }, 201);
  });
}
