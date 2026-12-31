import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, ok, notFound, conflict, forbidden } from '@/lib/api/http';
import { requireAuth } from '@/lib/auth/context';
import { writeAudit } from '@/lib/audit';
import { PRIORITY_LABELS, TICKET_CATEGORY_LABELS, TICKET_STATUS_LABELS, ticketSlaState } from '@/lib/sla';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const patchSchema = z.object({
  action: z.enum(['close', 'rate']),
  satisfaction: z.coerce.number().int().min(1).max(5).optional(),
  satisfactionComment: z.string().trim().max(500).optional(),
});

export async function GET(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const auth = await requireAuth(request);
    const isManager = auth.role === 'OWNER' || auth.role === 'ADMIN';
    const ticket = await prisma.supportTicket.findFirst({
      where: { id: params.id, teamId: auth.teamId },
      include: {
        creator: { select: { id: true, name: true, email: true } },
        assignee: { select: { id: true, name: true, email: true } },
        messages: {
          where: { isInternal: false },
          orderBy: { createdAt: 'asc' },
          include: { author: { select: { id: true, name: true } } },
        },
      },
    });
    if (!ticket) throw notFound('工单不存在或无权访问');
    if (!isManager && ticket.creatorId !== auth.user.id) throw forbidden('无权查看该工单');
    return ok({
      id: ticket.id,
      ticketNo: ticket.ticketNo,
      subject: ticket.subject,
      category: ticket.category,
      categoryLabel: TICKET_CATEGORY_LABELS[ticket.category] || ticket.category,
      priority: ticket.priority,
      priorityLabel: PRIORITY_LABELS[ticket.priority] || ticket.priority,
      status: ticket.status,
      statusLabel: TICKET_STATUS_LABELS[ticket.status] || ticket.status,
      description: ticket.description,
      attachments: ticket.attachmentsJson ? JSON.parse(ticket.attachmentsJson) : [],
      satisfaction: ticket.satisfaction,
      satisfactionComment: ticket.satisfactionComment,
      createdAt: ticket.createdAt.toISOString(),
      resolvedAt: ticket.resolvedAt?.toISOString() ?? null,
      sla: ticketSlaState(ticket),
      canReply: ticket.status !== 'CLOSED',
      canClose: ['OPEN', 'IN_PROGRESS', 'WAITING_USER', 'RESOLVED'].includes(ticket.status),
      canRate: ['RESOLVED', 'CLOSED'].includes(ticket.status),
      creator: ticket.creator,
      assignee: ticket.assignee,
      messages: ticket.messages.map((message) => ({
        id: message.id,
        authorType: message.authorType,
        body: message.body,
        createdAt: message.createdAt.toISOString(),
        author: message.author,
      })),
    });
  });
}

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const auth = await requireAuth(request);
    const body = patchSchema.parse(await request.json());
    const ticket = await prisma.supportTicket.findFirst({ where: { id: params.id, teamId: auth.teamId } });
    if (!ticket) throw notFound('工单不存在或无权访问');
    const isManager = auth.role === 'OWNER' || auth.role === 'ADMIN';
    if (!isManager && ticket.creatorId !== auth.user.id) throw forbidden('无权操作该工单');

    if (body.action === 'close') {
      if (ticket.status === 'CLOSED') throw conflict('工单已关闭');
      const updated = await prisma.supportTicket.update({
        where: { id: ticket.id },
        data: { status: 'CLOSED', resolvedAt: ticket.resolvedAt || new Date() },
      });
      await writeAudit({
        teamId: auth.teamId,
        actorId: auth.user.id,
        action: 'support.ticket_closed',
        target: `ticket:${ticket.id}`,
        metadata: { ticketNo: ticket.ticketNo },
      });
      return ok({ id: updated.id, status: updated.status, statusLabel: TICKET_STATUS_LABELS[updated.status], sla: ticketSlaState(updated) });
    }

    if (!['RESOLVED', 'CLOSED'].includes(ticket.status)) {
      throw conflict('工单解决后可进行满意度评价');
    }
    if (!body.satisfaction) throw conflict('请提供 1-5 星满意度评分');
    const updated = await prisma.supportTicket.update({
      where: { id: ticket.id },
      data: { satisfaction: body.satisfaction, satisfactionComment: body.satisfactionComment || null },
    });
    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: 'support.ticket_rated',
      target: `ticket:${ticket.id}`,
      metadata: { ticketNo: ticket.ticketNo, satisfaction: body.satisfaction },
    });
    return ok({ id: updated.id, satisfaction: updated.satisfaction, satisfactionComment: updated.satisfactionComment });
  });
}
