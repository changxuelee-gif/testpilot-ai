import { prisma } from '@/lib/db/prisma';
import { handle, ok } from '@/lib/api/http';
import { requireAuth } from '@/lib/auth/context';
import { getTeamUsage } from '@/lib/billing/quota';
import { getPublicPlans, serializePlan } from '@/lib/billing/service';
import { serializeInvoice, serializeOrder, serializeSubscription } from '@/lib/billing/serialize';
import { getCategorySettings } from '@/lib/settings';
import { parseLimits } from '@/lib/billing/defaults';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return handle(async () => {
    const auth = await requireAuth(request);
    const [usage, plans, billing, subscription, orders, invoices] = await Promise.all([
      getTeamUsage(auth.teamId),
      getPublicPlans(),
      getCategorySettings('billing'),
      prisma.subscription.findFirst({ where: { teamId: auth.teamId }, orderBy: { createdAt: 'desc' }, include: { plan: true } }),
      prisma.billingOrder.findMany({
        where: { teamId: auth.teamId },
        orderBy: { createdAt: 'desc' },
        take: 30,
        include: { plan: true, invoices: { orderBy: { createdAt: 'desc' } } },
      }),
      prisma.invoice.findMany({ where: { order: { teamId: auth.teamId } }, orderBy: { createdAt: 'desc' }, take: 30 }),
    ]);

    return ok({
      team: { id: auth.team.id, name: auth.team.name, plan: auth.team.plan },
      usage,
      subscription: serializeSubscription(subscription),
      plans: plans.map((plan) => {
        const loaded = serializePlan(plan);
        return {
          code: loaded.code,
          name: loaded.name,
          description: loaded.description,
          priceMonthly: loaded.priceMonthly,
          priceYearly: loaded.priceYearly,
          currency: loaded.currency,
          trialDays: loaded.trialDays,
          highlight: loaded.highlight,
          sortOrder: loaded.sortOrder,
          features: loaded.features,
          limits: parseLimits(loaded.limitsJson),
        };
      }),
      payment: {
        currency: billing.currency,
        onlinePaymentEnabled: billing.onlinePaymentEnabled,
        paymentProvider: billing.paymentProvider,
        paymentInstructions: billing.paymentInstructions,
        bankAccountName: billing.bankAccountName,
        bankName: billing.bankName,
        bankAccountNo: billing.bankAccountNo,
        invoiceEmail: billing.invoiceEmail,
        invoiceNote: billing.invoiceNote,
        gracePeriodDays: billing.gracePeriodDays,
        trialDays: billing.trialDays,
      },
      orders: orders.map((order) => serializeOrder(order)),
      invoices: invoices.map((invoice) => serializeInvoice(invoice)),
      canManage: auth.role === 'OWNER' || auth.role === 'ADMIN',
    });
  });
}
