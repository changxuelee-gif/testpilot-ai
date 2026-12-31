import { prisma } from '@/lib/db/prisma';
import { handle, ok } from '@/lib/api/http';
import { requirePlatformAdmin } from '@/lib/platform-admin';
import { getSystemHealth } from '@/lib/health';
import { serializeInvoice, serializeOrder } from '@/lib/billing/serialize';
import { getCategorySettings } from '@/lib/settings';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return handle(async () => {
    await requirePlatformAdmin(request);
    const [
      userCount,
      teamCount,
      projectCount,
      ticketOpenCount,
      ticketOverdueCount,
      pendingOrders,
      pendingInvoiceCount,
      pendingDataRequests,
      activeIncidents,
      recentOrders,
      recentTickets,
      recentAudit,
      health,
      general,
      billing,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.team.count(),
      prisma.project.count(),
      prisma.supportTicket.count({ where: { status: { notIn: ['RESOLVED', 'CLOSED'] } } }),
      prisma.supportTicket.count({
        where: {
          status: { notIn: ['RESOLVED', 'CLOSED'] },
          OR: [
            { firstRespondedAt: null, slaResponseDueAt: { lt: new Date() } },
            { slaResolveDueAt: { lt: new Date() } },
          ],
        },
      }),
      prisma.billingOrder.findMany({ where: { status: 'PENDING' }, select: { amount: true } }),
      prisma.invoice.count({ where: { status: 'REQUESTED' } }),
      prisma.dataRequest.count({ where: { status: { in: ['PENDING', 'PROCESSING'] } } }),
      prisma.serviceIncident.count({ where: { status: { in: ['INVESTIGATING', 'IDENTIFIED', 'MONITORING'] } } }),
      prisma.billingOrder.findMany({
        orderBy: { createdAt: 'desc' },
        take: 5,
        include: { plan: true, team: { select: { id: true, name: true } } },
      }),
      prisma.supportTicket.findMany({
        orderBy: { createdAt: 'desc' },
        take: 5,
        include: { creator: { select: { name: true, email: true } }, assignee: { select: { name: true } } },
      }),
      prisma.adminAuditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 8 }),
      getSystemHealth(),
      getCategorySettings('general').catch(() => null),
      getCategorySettings('billing').catch(() => null),
    ]);

    return ok({
      counts: {
        users: userCount,
        teams: teamCount,
        projects: projectCount,
        openTickets: ticketOpenCount,
        overdueTickets: ticketOverdueCount,
        pendingOrders: pendingOrders.length,
        pendingOrderAmount: pendingOrders.reduce((sum, order) => sum + Number(order.amount), 0),
        pendingInvoices: pendingInvoiceCount,
        pendingDataRequests,
        activeIncidents,
      },
      health,
      configState: {
        icpConfigured: Boolean(general?.icpNumber),
        emailEnabled: Boolean(health.email.enabled),
        emailRealConfigured: health.email.realConfigured,
        onlinePaymentEnabled: Boolean(billing?.onlinePaymentEnabled),
        aiConfigured: health.ai.configured,
        redisConfigured: health.redis.configured,
      },
      recentOrders: recentOrders.map((order) => ({ ...serializeOrder(order), team: order.team })),
      recentTickets: recentTickets.map((ticket) => ({
        id: ticket.id,
        ticketNo: ticket.ticketNo,
        subject: ticket.subject,
        priority: ticket.priority,
        status: ticket.status,
        createdAt: ticket.createdAt.toISOString(),
        creator: ticket.creator,
      })),
      recentAudit: recentAudit.map((log) => ({
        id: log.id,
        actorEmail: log.actorEmail,
        action: log.action,
        target: log.target,
        createdAt: log.createdAt.toISOString(),
      })),
      invoicesPending: pendingInvoiceCount,
    });
  });
}
