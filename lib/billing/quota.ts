import { prisma } from '@/lib/db/prisma';
import { ApiError } from '@/lib/api/http';
import { DEFAULT_FREE_LIMITS, DEFAULT_PLANS, QUOTA_LABELS, parseLimits, type PlanLimits } from '@/lib/billing/defaults';

export type QuotaResource = keyof PlanLimits;

export interface TeamUsage extends PlanLimits {
  teamId: string;
  planCode: string;
  planName: string;
  trialEndsAt: string | null;
  periodEnd: string | null;
  subscriptionStatus: string;
  limits: PlanLimits;
}

export function startOfMonth(date = new Date()) {
  return new Date(date.getFullYear(), date.getMonth(), 1, 0, 0, 0, 0);
}

function fallbackPlan(code: string): { name: string; limits: PlanLimits } {
  const found = DEFAULT_PLANS.find((plan) => plan.code === code) || DEFAULT_PLANS[0];
  return { name: found.name, limits: { ...found.limits } };
}

/**
 * 计算团队有效配额：优先使用订阅对应的 Plan；若订阅已过期超过宽限期则回退免费版配额。
 */
export async function getTeamEntitlements(teamId: string) {
  const team = await prisma.team.findUnique({ where: { id: teamId } });
  if (!team) throw new ApiError(404, 'NOT_FOUND', '团队不存在');

  const subscription = await prisma.subscription.findFirst({
    where: { teamId },
    orderBy: { createdAt: 'desc' },
    include: { plan: true },
  });
  let plan = subscription?.plan || (await prisma.plan.findUnique({ where: { code: team.plan } }));
  let planCode = plan?.code || team.plan || 'FREE';
  let planName = plan?.name || fallbackPlan(planCode).name;
  let limits = plan ? parseLimits(plan.limitsJson) : fallbackPlan(planCode).limits;
  let effectiveStatus = subscription?.status || 'ACTIVE';

  const periodEnd = subscription?.currentPeriodEnd || subscription?.trialEndsAt || null;
  if (subscription && periodEnd && planCode !== 'FREE') {
    const graceMs = 3 * 24 * 60 * 60 * 1000;
    if (['EXPIRED', 'CANCELED'].includes(subscription.status)) {
      effectiveStatus = 'EXPIRED';
    } else if (new Date(periodEnd).getTime() + graceMs < Date.now()) {
      effectiveStatus = 'EXPIRED';
    }
  }
  if (effectiveStatus === 'EXPIRED') {
    planCode = 'FREE';
    planName = fallbackPlan('FREE').name;
    limits = { ...DEFAULT_FREE_LIMITS };
  }

  return {
    team,
    planCode,
    planName,
    limits,
    subscription,
    subscriptionStatus: effectiveStatus,
    trialEndsAt: subscription?.trialEndsAt ? subscription.trialEndsAt.toISOString() : null,
    periodEnd: periodEnd ? new Date(periodEnd).toISOString() : null,
  };
}

export async function getTeamUsage(teamId: string): Promise<TeamUsage> {
  const entitlement = await getTeamEntitlements(teamId);
  const monthStart = startOfMonth();
  const [projects, members, apps, cases, tasksPerMonth, aiPerMonth] = await Promise.all([
    prisma.project.count({ where: { teamId } }),
    prisma.membership.count({ where: { teamId } }),
    prisma.application.count({ where: { project: { teamId } } }),
    prisma.testCase.count({ where: { project: { teamId } } }),
    prisma.testTask.count({ where: { project: { teamId }, createdAt: { gte: monthStart } } }),
    prisma.testCase.count({ where: { project: { teamId }, source: 'AI', createdAt: { gte: monthStart } } }),
  ]);
  return {
    teamId,
    planCode: entitlement.planCode,
    planName: entitlement.planName,
    trialEndsAt: entitlement.trialEndsAt,
    periodEnd: entitlement.periodEnd,
    subscriptionStatus: entitlement.subscriptionStatus,
    limits: entitlement.limits,
    projects,
    members,
    apps,
    cases,
    tasksPerMonth,
    aiPerMonth,
    apiRunsPerDay: 0,
  };
}

/**
 * 配额校验：超限时抛出 402 QUOTA_EXCEEDED，调用方无需自行判断。
 */
export async function assertQuota(teamId: string, resource: QuotaResource, adding = 1) {
  const entitlement = await getTeamEntitlements(teamId);
  const limit = entitlement.limits[resource];
  if (limit < 0) return;
  let used = 0;
  const monthStart = startOfMonth();
  if (resource === 'projects') used = await prisma.project.count({ where: { teamId } });
  else if (resource === 'members') used = await prisma.membership.count({ where: { teamId } });
  else if (resource === 'apps') used = await prisma.application.count({ where: { project: { teamId } } });
  else if (resource === 'cases') used = await prisma.testCase.count({ where: { project: { teamId } } });
  else if (resource === 'tasksPerMonth') used = await prisma.testTask.count({ where: { project: { teamId }, createdAt: { gte: monthStart } } });
  else if (resource === 'aiPerMonth') used = await prisma.testCase.count({ where: { project: { teamId }, source: 'AI', createdAt: { gte: monthStart } } });
  if (used + adding > limit) {
    throw new ApiError(
      402,
      'QUOTA_EXCEEDED',
      `当前套餐「${entitlement.planName}」的${QUOTA_LABELS[resource]}配额不足（已用 ${used}/${limit}），请前往「计费与订阅」升级套餐`,
      { resource, used, limit, planCode: entitlement.planCode, planName: entitlement.planName },
    );
  }
}
