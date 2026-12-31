import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, ok, notFound, badRequest } from '@/lib/api/http';
import { requirePlatformAdmin, writeAdminAudit } from '@/lib/platform-admin';
import {
  PRIORITY_LABELS,
  TICKET_CATEGORIES,
  TICKET_CATEGORY_LABELS,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  TICKET_STATUS_LABELS,
  ticketSlaState,
} from '@/lib/sla';
import { sendTemplateEmail, appUrl } from '@/lib/email/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function loadTicket(id: string) {
  return prisma.supportTicket.findUnique({
    where: { id },
    include: {
      team: { select: { id: true, name: true } },
      creator: { select: { id: true, name: true, email: true } },
      assignee: { select: { id: true, name: true, email: true } },
      messages: {
        orderBy: { createdAt: 'asc' },
        include: { author: { select: { id: true, name: true, email: true } } },
      },
    },
  });
}

function serializeTicket(ticket: NonNullable<Awaited<ReturnType<typeof loadTicket>>>) {
  return {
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
    firstRespondedAt: ticket.firstRespondedAt?.toISOString() ?? null,
    resolvedAt: ticket.resolvedAt?.toISOString() ?? null,
    createdAt: ticket.createdAt.toISOString(),
    updatedAt: ticket.updatedAt.toISOString(),
    team: ticket.team,
    creator: ticket.creator,
    assignee: ticket.assignee,
    sla: ticketSlaState(ticket),
    messages: ticket.messages.map((message) => ({
      id: message.id,
      authorType: message.authorType,
      isInternal: message.isInternal,
      body: message.body,
      createdAt: message.createdAt.toISOString(),
      author: message.author,
    })),
  };
}

export async function GET(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    await requirePlatformAdmin(request);
    const ticket = await loadTicket(params.id);
    if (!ticket) throw notFound('工单不存在');
    return ok(serializeTicket(ticket));
  });
}

const patchSchema = z.object({
  status: z.enum(TICKET_STATUSES).optional(),
  priority: z.enum(TICKET_PRIORITIES).optional(),
  category: z.enum(TICKET_CATEGORIES).optional(),
  assigneeId: z.string().trim().max(40).nullable().optional(),
});

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const ctx = await requirePlatformAdmin(request, { write: true });
    const body = patchSchema.parse(await request.json());
    const existing = await prisma.supportTicket.findUnique({ where: { id: params.id }, include: { creator: { select: { email: true } } } });
    if (!existing) throw notFound('工单不存在');

    if (body.assigneeId) {
      const assignee = await prisma.user.findFirst({ where: { id: body.assigneeId, isPlatformAdmin: true, isActive: true } });
      if (!assignee) throw badRequest('指派对象需为启用中的平台管理员');
    }
    const now = new Date();
    const data: Record<string, unknown> = {};
    if (body.status !== undefined) data.status = body.status;
    if (body.priority !== undefined) data.priority = body.priority;
    if (body.category !== undefined) data.category = body.category;
    if (body.assigneeId !== undefined) data.assigneeId = body.assigneeId || null;
    if (body.status && ['RESOLVED', 'CLOSED'].includes(body.status)) {
      data.resolvedAt = existing.resolvedAt || now;
    } else if (body.status && existing.resolvedAt) {
      data.resolvedAt = null;
    }
    if (body.priority && existing.slaResolveDueAt) {
      // 优先级变更时保留原始 SLA 截止时间，仅提示管理员关注
    }
    await prisma.supportTicket.update({ where: { id: existing.id }, data });
    if (body.status && body.status !== existing.status) {
      sendTemplateEmail(
        'ticket_reply',
        existing.creator.email,
        {
          ticketNo: existing.ticketNo,
          subject: existing.subject,
          preview: `工单状态已更新为「${TICKET_STATUS_LABELS[body.status] || body.status}」`,
          url: appUrl(`/support/${existing.id}`),
        },
        { ticketId: existing.id },
      ).catch(() => undefined);
    }
    await writeAdminAudit({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      action: 'ticket.updated',
      target: `ticket:${existing.id}`,
      metadata: { ticketNo: existing.ticketNo, fields: body },
      ip: ctx.ip,
    });
    const updated = await loadTicket(existing.id);
    if (!updated) throw notFound('工单不存在');
    return ok(serializeTicket(updated));
  });
}
