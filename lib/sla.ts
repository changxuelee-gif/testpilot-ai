import { getCategorySettings, type SlaSettings } from '@/lib/settings';

export const TICKET_PRIORITIES = ['URGENT', 'HIGH', 'NORMAL', 'LOW'] as const;
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];

export const TICKET_STATUSES = ['OPEN', 'IN_PROGRESS', 'WAITING_USER', 'RESOLVED', 'CLOSED'] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const TICKET_CATEGORIES = ['GENERAL', 'TECHNICAL', 'BILLING', 'ACCOUNT', 'COMPLIANCE'] as const;

export const PRIORITY_LABELS: Record<string, string> = {
  URGENT: '紧急',
  HIGH: '高',
  NORMAL: '普通',
  LOW: '低',
};

export const TICKET_STATUS_LABELS: Record<string, string> = {
  OPEN: '待处理',
  IN_PROGRESS: '处理中',
  WAITING_USER: '等待用户回复',
  RESOLVED: '已解决',
  CLOSED: '已关闭',
};

export const TICKET_CATEGORY_LABELS: Record<string, string> = {
  GENERAL: '通用咨询',
  TECHNICAL: '技术支持',
  BILLING: '计费与发票',
  ACCOUNT: '账号与团队',
  COMPLIANCE: '隐私与合规',
};

export function responseMinutes(sla: SlaSettings, priority: string) {
  if (priority === 'URGENT') return sla.urgentResponseMinutes;
  if (priority === 'HIGH') return sla.highResponseMinutes;
  if (priority === 'LOW') return sla.lowResponseMinutes;
  return sla.normalResponseMinutes;
}

export function resolveMinutes(sla: SlaSettings, priority: string) {
  if (priority === 'URGENT') return sla.urgentResolveMinutes;
  if (priority === 'HIGH') return sla.highResolveMinutes;
  if (priority === 'LOW') return sla.lowResolveMinutes;
  return sla.normalResolveMinutes;
}

export async function computeSlaDue(priority: string, createdAt = new Date()) {
  const sla = await getCategorySettings('sla');
  const response = new Date(createdAt.getTime() + responseMinutes(sla, priority) * 60 * 1000);
  const resolve = new Date(createdAt.getTime() + resolveMinutes(sla, priority) * 60 * 1000);
  return { responseDueAt: response, resolveDueAt: resolve, sla };
}

export function formatDurationMinutes(minutes: number) {
  if (minutes < 60) return `${minutes} 分钟`;
  if (minutes < 60 * 24) return `${Math.round((minutes / 60) * 10) / 10} 小时`;
  return `${Math.round((minutes / (60 * 24)) * 10) / 10} 天`;
}

export function ticketSlaState(ticket: {
  status: string;
  firstRespondedAt: Date | null;
  slaResponseDueAt: Date | null;
  slaResolveDueAt: Date | null;
  resolvedAt: Date | null;
}) {
  const now = Date.now();
  const closed = ['RESOLVED', 'CLOSED'].includes(ticket.status);
  const responseBreached = ticket.slaResponseDueAt && !ticket.firstRespondedAt ? now > ticket.slaResponseDueAt.getTime() : Boolean(ticket.firstRespondedAt && ticket.slaResponseDueAt && ticket.firstRespondedAt.getTime() > ticket.slaResponseDueAt.getTime());
  const resolveBreached = ticket.slaResolveDueAt
    ? closed && ticket.resolvedAt
      ? ticket.resolvedAt.getTime() > ticket.slaResolveDueAt.getTime()
      : !closed && now > ticket.slaResolveDueAt.getTime()
    : false;
  return {
    responseDue: ticket.slaResponseDueAt?.toISOString() || null,
    resolveDue: ticket.slaResolveDueAt?.toISOString() || null,
    responseBreached: Boolean(responseBreached),
    resolveBreached: Boolean(resolveBreached),
    overdue: Boolean(responseBreached || resolveBreached),
  };
}
