import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, ok, list, getPagination } from '@/lib/api/http';
import { requireAuth } from '@/lib/auth/context';
import { writeAudit } from '@/lib/audit';
import {
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  TICKET_STATUS_LABELS,
  PRIORITY_LABELS,
  computeSlaDue,
  formatDurationMinutes,
  responseMinutes,
  resolveMinutes,
  ticketSlaState,
} from '@/lib/sla';
import { generateTicketNo } from '@/lib/billing/service';
import { sendTemplateEmail, appUrl } from '@/lib/email/service';
import { getCategorySettings } from '@/lib/settings';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const createSchema = z.object({
  subject: z.string().trim().min(4, '主题至少 4 个字符').max(120, '主题最多 120 个字符'),
  category: z.enum(TICKET_CATEGORIES).default('GENERAL'),
  priority: z.enum(TICKET_PRIORITIES).default('NORMAL'),
  description: z.string().trim().min(10, '问题描述至少 10 个字符').max(5000, '问题描述最多 5000 个字符'),
  attachments: z.array(z.object({ name: z.string().max(120), url: z.string().max(500) })).max(5).optional(),
});

export async function GET(request: Request) {
  return handle(async () => {
    const auth = await requireAuth(request);
    const { page, pageSize, skip, take, url } = getPagination(request, { page: 1, pageSize: 20 });
    const status = url.searchParams.get('status');
    const isManager = auth.role === 'OWNER' || auth.role === 'ADMIN';
    const where = {
      teamId: auth.teamId,
      ...(isManager ? {} : { creatorId: auth.user.id }),
      ...(status ? { status } : {}),
    };
    const [rows, total] = await Promise.all([
      prisma.supportTicket.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: {
          creator: { select: { id: true, name: true, email: true } },
          assignee: { select: { id: true, name: true, email: true } },
          _count: { select: { messages: true } },
        },
      }),
      prisma.supportTicket.count({ where }),
    ]);
    const data = rows.map((ticket) => ({
      id: ticket.id,
      ticketNo: ticket.ticketNo,
      subject: ticket.subject,
      category: ticket.category,
      priority: ticket.priority,
      status: ticket.status,
      statusLabel: TICKET_STATUS_LABELS[ticket.status] || ticket.status,
      priorityLabel: PRIORITY_LABELS[ticket.priority] || ticket.priority,
      creator: ticket.creator,
      assignee: ticket.assignee,
      messageCount: ticket._count.messages,
      createdAt: ticket.createdAt.toISOString(),
      updatedAt: ticket.updatedAt.toISOString(),
      sla: ticketSlaState(ticket),
    }));
    return list(data, total, page, pageSize);
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const auth = await requireAuth(request);
    const body = createSchema.parse(await request.json());
    const now = new Date();
    const { responseDueAt, resolveDueAt, sla } = await computeSlaDue(body.priority, now);
    const ticket = await prisma.supportTicket.create({
      data: {
        ticketNo: generateTicketNo(),
        teamId: auth.teamId,
        creatorId: auth.user.id,
        subject: body.subject,
        category: body.category,
        priority: body.priority,
        status: 'OPEN',
        description: body.description,
        attachmentsJson: body.attachments?.length ? JSON.stringify(body.attachments) : '[]',
        slaResponseDueAt: responseDueAt,
        slaResolveDueAt: resolveDueAt,
      },
      include: { creator: { select: { id: true, name: true, email: true } } },
    });
    await prisma.ticketMessage.create({
      data: { ticketId: ticket.id, authorId: auth.user.id, authorType: 'USER', body: body.description },
    });
    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: 'support.ticket_created',
      target: `ticket:${ticket.id}`,
      metadata: { ticketNo: ticket.ticketNo, priority: body.priority, category: body.category },
    });

    const templateData = {
      ticketNo: ticket.ticketNo,
      subject: ticket.subject,
      priority: PRIORITY_LABELS[ticket.priority] || ticket.priority,
      responseDue: formatDurationMinutes(responseMinutes(sla, ticket.priority)),
      resolveDue: formatDurationMinutes(resolveMinutes(sla, ticket.priority)),
    };
    sendTemplateEmail('ticket_created', auth.user.email, { ...templateData, url: appUrl(`/support/${ticket.id}`) }, { ticketId: ticket.id }).catch(() => undefined);

    const [slaSettings, general] = await Promise.all([
      getCategorySettings('ops').catch(() => null),
      getCategorySettings('general').catch(() => null),
    ]);
    const staffRecipients = new Set<string>();
    if (slaSettings?.adminAlertEmail) staffRecipients.add(slaSettings.adminAlertEmail);
    if (general?.supportEmail) staffRecipients.add(general.supportEmail);
    for (const to of staffRecipients) {
      if (to === auth.user.email) continue;
      sendTemplateEmail('ticket_created', to, { ...templateData, url: appUrl('/admin/tickets') }, { ticketId: ticket.id }).catch(() => undefined);
    }

    return ok(
      {
        id: ticket.id,
        ticketNo: ticket.ticketNo,
        subject: ticket.subject,
        category: ticket.category,
        priority: ticket.priority,
        status: ticket.status,
        statusLabel: TICKET_STATUS_LABELS[ticket.status],
        sla: ticketSlaState(ticket),
        createdAt: ticket.createdAt.toISOString(),
      },
      201,
    );
  });
}
