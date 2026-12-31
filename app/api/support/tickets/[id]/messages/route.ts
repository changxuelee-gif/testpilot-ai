import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, ok, notFound, conflict, forbidden } from '@/lib/api/http';
import { requireAuth } from '@/lib/auth/context';
import { writeAudit } from '@/lib/audit';
import { sendTemplateEmail, appUrl } from '@/lib/email/service';
import { getCategorySettings } from '@/lib/settings';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const schema = z.object({
  body: z.string().trim().min(1, '回复内容不能为空').max(5000, '回复内容最多 5000 个字符'),
});

export async function POST(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const auth = await requireAuth(request);
    const input = schema.parse(await request.json());
    const ticket = await prisma.supportTicket.findFirst({ where: { id: params.id, teamId: auth.teamId } });
    if (!ticket) throw notFound('工单不存在或无权访问');
    const isManager = auth.role === 'OWNER' || auth.role === 'ADMIN';
    if (!isManager && ticket.creatorId !== auth.user.id) throw forbidden('无权回复该工单');
    if (ticket.status === 'CLOSED') throw conflict('工单已关闭，无法继续回复；如有新问题请重新创建工单');

    const message = await prisma.ticketMessage.create({
      data: { ticketId: ticket.id, authorId: auth.user.id, authorType: 'USER', body: input.body },
      include: { author: { select: { id: true, name: true } } },
    });
    const nextStatus = ['WAITING_USER', 'RESOLVED'].includes(ticket.status) ? 'IN_PROGRESS' : ticket.status;
    await prisma.supportTicket.update({
      where: { id: ticket.id },
      data: {
        status: nextStatus,
        ...(nextStatus === 'IN_PROGRESS' && ticket.resolvedAt ? { resolvedAt: null } : {}),
      },
    });
    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: 'support.ticket_replied',
      target: `ticket:${ticket.id}`,
      metadata: { ticketNo: ticket.ticketNo },
    });

    const [ops, general] = await Promise.all([getCategorySettings('ops').catch(() => null), getCategorySettings('general').catch(() => null)]);
    const recipients = new Set<string>();
    if (ops?.adminAlertEmail) recipients.add(ops.adminAlertEmail);
    if (general?.supportEmail) recipients.add(general.supportEmail);
    for (const to of recipients) {
      sendTemplateEmail(
        'ticket_reply',
        to,
        { ticketNo: ticket.ticketNo, subject: ticket.subject, preview: input.body.slice(0, 200), url: appUrl('/admin/tickets') },
        { ticketId: ticket.id },
      ).catch(() => undefined);
    }

    return ok(
      {
        id: message.id,
        authorType: message.authorType,
        body: message.body,
        createdAt: message.createdAt.toISOString(),
        author: message.author,
        ticketStatus: nextStatus,
      },
      201,
    );
  });
}
