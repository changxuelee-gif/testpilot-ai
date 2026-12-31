import crypto from 'crypto';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import { ApiError } from '@/lib/api/http';
import { getCategorySettings } from '@/lib/settings';
import { sendTemplateEmail, appUrl } from '@/lib/email/service';
import { logger } from '@/lib/logger';

export function generateOrderNo() {
  const d = new Date();
  const date = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  return `ORD-${date}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

export function generateInvoiceNo() {
  const d = new Date();
  const date = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  return `INV-${date}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

export function generateTicketNo() {
  const d = new Date();
  const date = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  return `TK-${date}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

export function generateDataRequestNo() {
  const d = new Date();
  const date = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  return `DR-${date}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

export function addMonths(date: Date, months: number) {
  const next = new Date(date);
  next.setMonth(next.getMonth() + months);
  return next;
}

export function serializePlan<T extends { priceMonthly: Prisma.Decimal | number; priceYearly: Prisma.Decimal | number; featuresJson: string; limitsJson: string }>(plan: T) {
  let features: string[] = [];
  let limits: Record<string, number> = {};
  try {
    features = JSON.parse(plan.featuresJson);
  } catch {
    features = [];
  }
  try {
    limits = JSON.parse(plan.limitsJson);
  } catch {
    limits = {};
  }
  return {
    ...plan,
    priceMonthly: Number(plan.priceMonthly),
    priceYearly: Number(plan.priceYearly),
    features,
    limits,
  };
}

export async function getPublicPlans() {
  return prisma.plan.findMany({
    where: { isPublic: true, isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  });
}

export function planAmount(plan: { priceMonthly: Prisma.Decimal | number; priceYearly: Prisma.Decimal | number }, cycle: 'MONTHLY' | 'YEARLY') {
  return Number(cycle === 'YEARLY' ? plan.priceYearly : plan.priceMonthly);
}

interface CreateOrderInput {
  planCode: string;
  billingCycle: 'MONTHLY' | 'YEARLY';
  invoiceTitle?: string;
  invoiceTaxNo?: string;
  invoiceEmail?: string;
  remark?: string;
  paymentMethod?: string;
}

export async function createBillingOrder(teamId: string, userId: string, input: CreateOrderInput) {
  const plan = await prisma.plan.findUnique({ where: { code: input.planCode } });
  if (!plan || !plan.isActive) throw new ApiError(400, 'PLAN_UNAVAILABLE', '所选套餐不存在或已下架');
  if (input.planCode === 'FREE' || Number(plan.priceMonthly) === 0) {
    // 免费套餐或需联系销售的企业版：免费套餐直接切换，企业版生成 0 元咨询订单
    if (input.planCode === 'FREE') {
      await switchTeamToFreePlan(teamId, userId);
      return { freeSwitch: true as const, order: null };
    }
  }
  const amount = planAmount(plan, input.billingCycle);
  const settings = await getCategorySettings('billing');
  const order = await prisma.billingOrder.create({
    data: {
      orderNo: generateOrderNo(),
      teamId,
      planCode: plan.code,
      billingCycle: input.billingCycle,
      amount,
      currency: plan.currency || settings.currency || 'CNY',
      status: 'PENDING',
      paymentMethod: input.paymentMethod || (settings.onlinePaymentEnabled ? settings.paymentProvider : 'MANUAL_TRANSFER'),
      invoiceTitle: input.invoiceTitle || null,
      invoiceTaxNo: input.invoiceTaxNo || null,
      invoiceEmail: input.invoiceEmail || null,
      remark: input.remark || null,
      createdBy: userId,
    },
    include: { plan: true, team: true },
  });
  return { freeSwitch: false as const, order };
}

async function switchTeamToFreePlan(teamId: string, userId: string) {
  await prisma.$transaction(async (tx) => {
    await tx.team.update({ where: { id: teamId }, data: { plan: 'FREE' } });
    const existing = await tx.subscription.findFirst({ where: { teamId }, orderBy: { createdAt: 'desc' } });
    if (existing) {
      await tx.subscription.update({
        where: { id: existing.id },
        data: { planCode: 'FREE', status: 'ACTIVE', currentPeriodStart: new Date(), currentPeriodEnd: null, trialEndsAt: null, cancelAtPeriodEnd: false },
      });
    } else {
      const freePlan = await tx.plan.findUnique({ where: { code: 'FREE' } });
      if (freePlan) {
        await tx.subscription.create({
          data: {
            teamId,
            planCode: 'FREE',
            status: 'ACTIVE',
            billingCycle: 'MONTHLY',
            currentPeriodStart: new Date(),
            createdBy: userId,
          },
        });
      }
    }
  });
}

/**
 * 注册时为团队创建套餐订阅（默认套餐 + 试用期）
 */
export async function initializeTeamSubscription(teamId: string, userId: string) {
  const billing = await getCategorySettings('billing').catch(() => null);
  const planCode = billing?.defaultPlanCode || 'FREE';
  const plan = await prisma.plan.findUnique({ where: { code: planCode } });
  const code = plan?.code || 'FREE';
  const trialDays = plan?.trialDays ?? billing?.trialDays ?? 0;
  const now = new Date();
  const trialEndsAt = trialDays > 0 ? new Date(now.getTime() + trialDays * 24 * 60 * 60 * 1000) : null;
  await prisma.subscription.create({
    data: {
      teamId,
      planCode: code,
      status: trialEndsAt ? 'TRIALING' : 'ACTIVE',
      billingCycle: 'MONTHLY',
      startedAt: now,
      currentPeriodStart: now,
      currentPeriodEnd: trialEndsAt,
      trialEndsAt,
      createdBy: userId,
    },
  });
  await prisma.team.update({ where: { id: teamId }, data: { plan: code } });
}

/**
 * 管理员确认订单收款：更新订单、套餐、订阅周期，并发送通知邮件。
 */
export async function confirmOrderPaid(orderId: string, adminLabel: string, paymentReference?: string) {
  const order = await prisma.billingOrder.findUnique({ where: { id: orderId }, include: { plan: true, team: true } });
  if (!order) throw new ApiError(404, 'NOT_FOUND', '订单不存在');
  if (order.status === 'PAID') throw new ApiError(409, 'ORDER_PAID', '订单已确认收款，无需重复操作');
  if (order.status === 'CANCELED' || order.status === 'REFUNDED') {
    throw new ApiError(409, 'ORDER_CLOSED', '订单已关闭，无法确认收款');
  }
  const now = new Date();
  const months = order.billingCycle === 'YEARLY' ? 12 : 1;
  const periodEnd = addMonths(now, months);

  await prisma.$transaction(async (tx) => {
    await tx.billingOrder.update({
      where: { id: order.id },
      data: {
        status: 'PAID',
        paidAt: now,
        confirmedBy: adminLabel,
        paymentReference: paymentReference || order.paymentReference,
      },
    });
    await tx.team.update({ where: { id: order.teamId }, data: { plan: order.planCode } });
    const existing = await tx.subscription.findFirst({ where: { teamId: order.teamId }, orderBy: { createdAt: 'desc' } });
    if (existing) {
      await tx.subscription.update({
        where: { id: existing.id },
        data: {
          planCode: order.planCode,
          status: 'ACTIVE',
          billingCycle: order.billingCycle,
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
          trialEndsAt: null,
          cancelAtPeriodEnd: false,
        },
      });
    } else {
      await tx.subscription.create({
        data: {
          teamId: order.teamId,
          planCode: order.planCode,
          status: 'ACTIVE',
          billingCycle: order.billingCycle,
          startedAt: now,
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
          createdBy: order.createdBy,
        },
      });
    }
  });

  const owner = await prisma.user.findUnique({ where: { id: order.team.ownerId }, select: { email: true } });
  const recipients = new Set<string>();
  if (owner?.email) recipients.add(owner.email);
  if (order.invoiceEmail) recipients.add(order.invoiceEmail);
  const creator = order.createdBy ? await prisma.user.findUnique({ where: { id: order.createdBy }, select: { email: true } }) : null;
  if (creator?.email) recipients.add(creator.email);
  for (const to of recipients) {
    sendTemplateEmail(
      'order_paid',
      to,
      {
        orderNo: order.orderNo,
        amount: Number(order.amount).toFixed(2),
        currency: order.currency,
        planName: order.plan.name,
        billingCycle: order.billingCycle === 'YEARLY' ? '年付' : '月付',
        periodEnd: periodEnd.toISOString().slice(0, 10),
        url: appUrl('/billing'),
      },
      { orderId: order.id },
    ).catch((error) => logger.error('order paid email failed', { error: String(error) }));
  }

  return { orderId: order.id, periodEnd };
}
