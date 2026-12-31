import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, ok, notFound, conflict } from '@/lib/api/http';
import { requireAuth } from '@/lib/auth/context';
import { assertBillingRole } from '@/lib/billing/access';
import { serializeOrder } from '@/lib/billing/serialize';
import { writeAudit } from '@/lib/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const patchSchema = z.object({
  paymentReference: z.string().trim().max(160).optional(),
  remark: z.string().trim().max(500).optional(),
  invoiceTitle: z.string().trim().max(200).optional(),
  invoiceTaxNo: z.string().trim().max(80).optional(),
  invoiceEmail: z.union([z.string().trim().email('请输入有效的发票接收邮箱'), z.literal('')]).optional(),
});

export async function GET(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const auth = await requireAuth(request);
    const order = await prisma.billingOrder.findFirst({
      where: { id: params.id, teamId: auth.teamId },
      include: { plan: true, invoices: { orderBy: { createdAt: 'desc' } } },
    });
    if (!order) throw notFound('订单不存在或无权访问');
    return ok(serializeOrder(order));
  });
}

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const auth = await requireAuth(request);
    assertBillingRole(auth.role);
    const body = patchSchema.parse(await request.json());
    const order = await prisma.billingOrder.findFirst({ where: { id: params.id, teamId: auth.teamId } });
    if (!order) throw notFound('订单不存在或无权访问');
    if (!['PENDING', 'PAID'].includes(order.status)) {
      throw conflict('订单已关闭或已退款，无法修改');
    }
    if (order.status === 'PAID' && body.paymentReference !== undefined) {
      throw conflict('订单已确认收款，无法修改支付流水号');
    }
    const updated = await prisma.billingOrder.update({
      where: { id: order.id },
      data: {
        ...(body.paymentReference !== undefined && order.status === 'PENDING' ? { paymentReference: body.paymentReference || null } : {}),
        ...(body.remark !== undefined ? { remark: body.remark || null } : {}),
        ...(body.invoiceTitle !== undefined ? { invoiceTitle: body.invoiceTitle || null } : {}),
        ...(body.invoiceTaxNo !== undefined ? { invoiceTaxNo: body.invoiceTaxNo || null } : {}),
        ...(body.invoiceEmail !== undefined ? { invoiceEmail: body.invoiceEmail || null } : {}),
      },
      include: { plan: true, invoices: { orderBy: { createdAt: 'desc' } } },
    });
    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: 'billing.order_updated',
      target: `order:${order.id}`,
      metadata: { fields: Object.keys(body), status: order.status },
    });
    return ok(serializeOrder(updated));
  });
}
