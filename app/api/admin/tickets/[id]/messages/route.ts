import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, ok, notFound, conflict } from '@/lib/api/http';
import { requirePlatformAdmin, writeAdminAudit } from '@/lib/platform-admin';
import { sendTemplateEmail, appUrl } from '@/lib/email/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const schema = z.object({
  body: z.string().trim().min(1, '回复内容不能为空').max(5000, '回复内容最多 5000 个字符'),
  isInternal: z.boolean().default(false),
});

export async function POST(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const ctx = await requirePlatformAdmin(request, { write: true });
    const input = schema.parse(await request.json());
    const ticket = await prisma.supportTicket.findUnique({ where: { id: params.id }, include: { creator: { select: { email: true } } } });
    if (!ticket) throw notFound('工单不存在');
    if (ticket.status === 'CLOSED') throw conflict('工单已关闭，请先重新打开状态后再回复');

    const now = new Date();
    const message = await prisma.ticketMessage.create({
      data: {
        ticketId: ticket.id,
        authorId: ctx.user.id,
        authorType: 'STAFF',
        body: input.body,
        isInternal: input.isInternal,
      },
      include: { author: { select: { id: true, name: true, email: true } } },
    });
    const data: Record<string, unknown> = {};
    if (!ticket.firstRespondedAt) data.firstRespondedAt = now;
    if (!input.isInternal && ['OPEN', 'WAITING_USER'].includes(ticket.status)) data.status = 'IN_PROGRESS';
    if (!input.isInternal && ticket.status === 'RESOLVED') {
      data.status = 'IN_PROGRESS';
      data.resolvedAt = null;
    }
    if (Object.keys(data).length > 0) {
      await prisma.supportTicket.update({ where: { id: ticket.id }, data });
    }
    if (!input.isInternal) {
      sendTemplateEmail(
        'ticket_reply',
        ticket.creator.email,
        {
          ticketNo: ticket.ticketNo,
          subject: ticket.subject,
          preview: input.body.slice(0, 300),
          url: appUrl(`/support/${ticket.id}`),
        },
        { ticketId: ticket.id },
      ).catch(() => undefined);
    }
    await writeAdminAudit({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      action: input.isInternal ? 'ticket.internal_note_added' : 'ticket.staff_replied',
      target: `ticket:${ticket.id}`,
      metadata: { ticketNo: ticket.ticketNo, isInternal: input.isInternal },
      ip: ctx.ip,
    });
    return ok(
      {
        id: message.id,
        authorType: message.authorType,
        isInternal: message.isInternal,
        body: message.body,
        createdAt: message.createdAt.toISOString(),
        author: message.author,
        status: (data.status as string | undefined) || ticket.status,
      },
      201,
    );
  });
}
