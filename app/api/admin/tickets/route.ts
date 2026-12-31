import { prisma } from '@/lib/db/prisma';
import { handle, list, getPagination } from '@/lib/api/http';
import { requirePlatformAdmin } from '@/lib/platform-admin';
import { PRIORITY_LABELS, TICKET_STATUS_LABELS, ticketSlaState } from '@/lib/sla';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return handle(async () => {
    await requirePlatformAdmin(request);
    const { page, pageSize, skip, take, url } = getPagination(request, { page: 1, pageSize: 20 });
    const status = url.searchParams.get('status');
    const priority = url.searchParams.get('priority');
    const q = url.searchParams.get('q')?.trim();
    const where = {
      ...(status ? { status } : {}),
      ...(priority ? { priority } : {}),
      ...(q
        ? {
            OR: [
              { ticketNo: { contains: q } },
              { subject: { contains: q } },
              { creator: { email: { contains: q } } },
              { team: { name: { contains: q } } },
            ],
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      prisma.supportTicket.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: {
          team: { select: { id: true, name: true } },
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
      priorityLabel: PRIORITY_LABELS[ticket.priority] || ticket.priority,
      status: ticket.status,
      statusLabel: TICKET_STATUS_LABELS[ticket.status] || ticket.status,
      team: ticket.team,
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
