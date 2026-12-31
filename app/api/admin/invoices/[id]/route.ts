import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, ok, notFound, conflict } from '@/lib/api/http';
import { requirePlatformAdmin, writeAdminAudit } from '@/lib/platform-admin';
import { serializeInvoice } from '@/lib/billing/serialize';
import { sendTemplateEmail, appUrl } from '@/lib/email/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const patchSchema = z.object({
  action: z.enum(['issue', 'reject']),
  invoiceUrl: z.union([z.string().trim().url('请输入有效的下载链接'), z.literal('')]).optional(),
  remark: z.string().trim().max(500).optional(),
});

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const ctx = await requirePlatformAdmin(request, { write: true });
    const body = patchSchema.parse(await request.json());
    const invoice = await prisma.invoice.findUnique({
      where: { id: params.id },
      include: { order: { include: { team: { include: { owner: { select: { email: true } } } } } } },
    });
    if (!invoice) throw notFound('发票不存在');

    if (body.action === 'issue') {
      if (invoice.status === 'ISSUED') throw conflict('发票已开具');
      if (invoice.status === 'REJECTED') throw conflict('发票申请已驳回，无法直接开具');
      const updated = await prisma.invoice.update({
        where: { id: invoice.id },
        data: {
          status: 'ISSUED',
          issuedAt: new Date(),
          invoiceUrl: body.invoiceUrl || null,
          ...(body.remark !== undefined ? { remark: body.remark || null } : {}),
        },
      });
      const recipient = invoice.email || invoice.order.invoiceEmail || invoice.order.team.owner.email;
      if (recipient) {
        sendTemplateEmail(
          'invoice_issued',
          recipient,
          {
            orderNo: invoice.order.orderNo,
            invoiceNo: invoice.invoiceNo,
            title: invoice.title,
            amount: Number(invoice.amount).toFixed(2),
            currency: invoice.order.currency,
            url: body.invoiceUrl || appUrl('/billing'),
          },
          { invoiceId: invoice.id },
        ).catch(() => undefined);
      }
      await writeAdminAudit({
        actorId: ctx.user.id,
        actorEmail: ctx.user.email,
        action: 'invoice.issued',
        target: `invoice:${invoice.id}`,
        metadata: { invoiceNo: invoice.invoiceNo, orderNo: invoice.order.orderNo, amount: Number(invoice.amount) },
        ip: ctx.ip,
      });
      return ok(serializeInvoice(updated));
    }

    if (invoice.status !== 'REQUESTED') throw conflict('仅待处理的发票申请可驳回');
    const updated = await prisma.invoice.update({
      where: { id: invoice.id },
      data: { status: 'REJECTED', ...(body.remark !== undefined ? { remark: body.remark || null } : {}) },
    });
    await writeAdminAudit({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      action: 'invoice.rejected',
      target: `invoice:${invoice.id}`,
      metadata: { invoiceNo: invoice.invoiceNo, remark: body.remark || null },
      ip: ctx.ip,
    });
    return ok(serializeInvoice(updated));
  });
}
