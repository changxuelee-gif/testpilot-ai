import type { BillingOrder, Invoice, Plan, Subscription } from '@prisma/client';

type DecimalLike = { toString(): string } | number;

export function toNumber(value: DecimalLike | null | undefined): number {
  if (value === null || value === undefined) return 0;
  return Number(value.toString());
}

export function serializeOrder<T extends BillingOrder & { plan?: Plan | null; invoices?: Invoice[] }>(order: T) {
  const { amount, plan, invoices, ...rest } = order;
  return {
    ...rest,
    amount: toNumber(amount),
    paidAt: order.paidAt?.toISOString() ?? null,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
    plan: plan
      ? { id: plan.id, code: plan.code, name: plan.name, currency: plan.currency }
      : undefined,
    invoices: invoices?.map((invoice) => serializeInvoice(invoice)),
  };
}

export function serializeInvoice(invoice: Invoice) {
  return {
    ...invoice,
    amount: toNumber(invoice.amount),
    issuedAt: invoice.issuedAt?.toISOString() ?? null,
    createdAt: invoice.createdAt.toISOString(),
    updatedAt: invoice.updatedAt.toISOString(),
  };
}

export function serializeSubscription(
  sub: (Subscription & { plan?: Plan | null }) | null,
) {
  if (!sub) return null;
  const { plan, ...rest } = sub;
  return {
    ...rest,
    plan: plan ? { code: plan.code, name: plan.name } : undefined,
    startedAt: sub.startedAt.toISOString(),
    currentPeriodStart: sub.currentPeriodStart?.toISOString() ?? null,
    currentPeriodEnd: sub.currentPeriodEnd?.toISOString() ?? null,
    trialEndsAt: sub.trialEndsAt?.toISOString() ?? null,
    createdAt: sub.createdAt.toISOString(),
    updatedAt: sub.updatedAt.toISOString(),
  };
}

