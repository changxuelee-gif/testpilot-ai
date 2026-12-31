import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, ok, notFound, conflict } from '@/lib/api/http';
import { requirePlatformAdmin, writeAdminAudit } from '@/lib/platform-admin';
import { confirmOrderPaid } from '@/lib/billing/service';
import { serializeOrder } from '@/lib/billing/serialize';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const patchSchema = z.object({
  action: z.enum(['confirm', 'cancel', 'refund', 'update']),
  paymentReference: z.string().trim().max(160).optional(),
  remark: z.string().trim().max(500).optional(),
  invoiceTitle: z.string().trim().max(200).optional(),
  invoiceTaxNo: z.string().trim().max(80).optional(),
  invoiceEmail: z.union([z.string().trim().email('请输入有效的邮箱'), z.literal('')]).optional(),
});

export async function GET(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    await requirePlatformAdmin(request);
    const order = await prisma.billingOrder.findUnique({
      where: { id: params.id },
      include: {
        plan: true,
        invoices: { orderBy: { createdAt: 'desc' } },
        team: { select: { id: true, name: true, slug: true, plan: true, owner: { select: { name: true, email: true } } } },
      },
    });
    if (!order) throw notFound('订单不存在');
    return ok({ ...serializeOrder(order), team: order.team });
  });
}

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const ctx = await requirePlatformAdmin(request, { write: true });
    const body = patchSchema.parse(await request.json());
    const order = await prisma.billingOrder.findUnique({ where: { id: params.id } });
    if (!order) throw notFound('订单不存在');

    if (body.action === 'confirm') {
      const result = await confirmOrderPaid(order.id, ctx.user.email, body.paymentReference);
      await writeAdminAudit({
        actorId: ctx.user.id,
        actorEmail: ctx.user.email,
        action: 'order.confirmed',
        target: `order:${order.id}`,
        metadata: { orderNo: order.orderNo, amount: Number(order.amount), periodEnd: result.periodEnd.toISOString() },
        ip: ctx.ip,
      });
    } else if (body.action === 'cancel') {
      if (order.status !== 'PENDING') throw conflict('仅待支付订单可取消');
      await prisma.billingOrder.update({ where: { id: order.id }, data: { status: 'CANCELED', remark: body.remark || order.remark } });
      await writeAdminAudit({
        actorId: ctx.user.id,
        actorEmail: ctx.user.email,
        action: 'order.canceled',
        target: `order:${order.id}`,
        metadata: { orderNo: order.orderNo, remark: body.remark || null },
        ip: ctx.ip,
      });
    } else if (body.action === 'refund') {
      if (order.status !== 'PAID') throw conflict('仅已支付订单可标记退款');
      await prisma.$transaction(async (tx) => {
        await tx.billingOrder.update({
          where: { id: order.id },
          data: { status: 'REFUNDED', remark: body.remark ? `${order.remark ? `${order.remark}; ` : ''}退款备注：${body.remark}` : order.remark },
        });
        const team = await tx.team.findUnique({ where: { id: order.teamId } });
        if (team && team.plan === order.planCode) {
          await tx.team.update({ where: { id: team.id }, data: { plan: 'FREE' } });
          const latest = await tx.subscription.findFirst({ where: { teamId: team.id }, orderBy: { createdAt: 'desc' } });
          if (latest) {
            await tx.subscription.update({
              where: { id: latest.id },
              data: { planCode: 'FREE', status: 'ACTIVE', currentPeriodStart: new Date(), currentPeriodEnd: null, trialEndsAt: null, cancelAtPeriodEnd: false },
            });
          }
        }
      });
      await writeAdminAudit({
        actorId: ctx.user.id,
        actorEmail: ctx.user.email,
        action: 'order.refunded',
        target: `order:${order.id}`,
        metadata: { orderNo: order.orderNo, amount: Number(order.amount), teamDowngradedToFree: true },
        ip: ctx.ip,
      });
    } else {
      const updated = await prisma.billingOrder.update({
        where: { id: order.id },
        data: {
          ...(body.paymentReference !== undefined && order.status === 'PENDING' ? { paymentReference: body.paymentReference || null } : {}),
          ...(body.remark !== undefined ? { remark: body.remark || null } : {}),
          ...(body.invoiceTitle !== undefined ? { invoiceTitle: body.invoiceTitle || null } : {}),
          ...(body.invoiceTaxNo !== undefined ? { invoiceTaxNo: body.invoiceTaxNo || null } : {}),
          ...(body.invoiceEmail !== undefined ? { invoiceEmail: body.invoiceEmail || null } : {}),
        },
      });
      await writeAdminAudit({
        actorId: ctx.user.id,
        actorEmail: ctx.user.email,
        action: 'order.updated',
        target: `order:${updated.id}`,
        metadata: { orderNo: updated.orderNo, fields: Object.keys(body) },
        ip: ctx.ip,
      });
    }

    const latest = await prisma.billingOrder.findUnique({
      where: { id: order.id },
      include: {
        plan: true,
        invoices: { orderBy: { createdAt: 'desc' } },
        team: { select: { id: true, name: true, slug: true, plan: true, owner: { select: { name: true, email: true } } } },
      },
    });
    if (!latest) throw notFound('订单不存在');
    return ok({ ...serializeOrder(latest), team: latest.team });
  });
}
