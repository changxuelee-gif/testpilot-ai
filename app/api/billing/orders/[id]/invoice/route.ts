import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, ok, notFound, conflict } from '@/lib/api/http';
import { requireAuth } from '@/lib/auth/context';
import { assertBillingRole } from '@/lib/billing/access';
import { generateInvoiceNo } from '@/lib/billing/service';
import { serializeInvoice } from '@/lib/billing/serialize';
import { writeAudit } from '@/lib/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const schema = z.object({
  title: z.string().trim().min(2, '发票抬头至少 2 个字符').max(200),
  taxNo: z.string().trim().max(80).optional(),
  email: z.string().trim().email('请输入有效的发票接收邮箱').optional(),
  remark: z.string().trim().max(500).optional(),
});

export async function POST(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const auth = await requireAuth(request);
    assertBillingRole(auth.role);
    const body = schema.parse(await request.json());
    const order = await prisma.billingOrder.findFirst({
      where: { id: params.id, teamId: auth.teamId },
      include: { invoices: true, plan: true },
    });
    if (!order) throw notFound('订单不存在或无权访问');
    if (order.status !== 'PAID') throw conflict('仅已确认收款的订单可申请发票');
    if (order.invoices.some((invoice) => ['REQUESTED', 'ISSUED'].includes(invoice.status))) {
      throw conflict('该订单已申请或已开具发票');
    }
    const invoice = await prisma.invoice.create({
      data: {
        invoiceNo: generateInvoiceNo(),
        orderId: order.id,
        title: body.title,
        taxNo: body.taxNo || order.invoiceTaxNo || null,
        email: body.email || order.invoiceEmail || auth.user.email,
        amount: order.amount,
        status: 'REQUESTED',
        remark: body.remark || null,
      },
    });
    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: 'billing.invoice_requested',
      target: `invoice:${invoice.id}`,
      metadata: { orderNo: order.orderNo, title: body.title, amount: Number(order.amount) },
    });
    return ok(serializeInvoice(invoice), 201);
  });
}
