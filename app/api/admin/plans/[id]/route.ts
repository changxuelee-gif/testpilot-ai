import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, ok, notFound, conflict, badRequest } from '@/lib/api/http';
import { requirePlatformAdmin, writeAdminAudit } from '@/lib/platform-admin';
import { serializePlan } from '@/lib/billing/service';
import { planLimitsSchema as limitsSchema } from '@/lib/billing/access';
import { revalidatePublicSite } from '@/lib/public-revalidation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const patchSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().max(1000).optional(),
  priceMonthly: z.coerce.number().min(0).max(9999999).optional(),
  priceYearly: z.coerce.number().min(0).max(9999999).optional(),
  currency: z.string().trim().length(3).optional(),
  trialDays: z.coerce.number().int().min(0).max(365).optional(),
  isPublic: z.boolean().optional(),
  isActive: z.boolean().optional(),
  highlight: z.boolean().optional(),
  sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
  features: z.array(z.string().trim().max(160)).max(30).optional(),
  limits: limitsSchema.optional(),
});

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const ctx = await requirePlatformAdmin(request, { write: true });
    const body = patchSchema.parse(await request.json());
    const plan = await prisma.plan.findUnique({ where: { id: params.id } });
    if (!plan) throw notFound('套餐不存在');
    const priceMonthly = body.priceMonthly ?? Number(plan.priceMonthly);
    const priceYearly = body.priceYearly ?? Number(plan.priceYearly);
    if (priceYearly > 0 && priceMonthly > 0 && priceYearly < priceMonthly) {
      throw badRequest('年付价格不应低于月付价格');
    }
    const updated = await prisma.plan.update({
      where: { id: plan.id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.priceMonthly !== undefined ? { priceMonthly: body.priceMonthly } : {}),
        ...(body.priceYearly !== undefined ? { priceYearly: body.priceYearly } : {}),
        ...(body.currency !== undefined ? { currency: body.currency.toUpperCase() } : {}),
        ...(body.trialDays !== undefined ? { trialDays: body.trialDays } : {}),
        ...(body.isPublic !== undefined ? { isPublic: body.isPublic } : {}),
        ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
        ...(body.highlight !== undefined ? { highlight: body.highlight } : {}),
        ...(body.sortOrder !== undefined ? { sortOrder: body.sortOrder } : {}),
        ...(body.features !== undefined ? { featuresJson: JSON.stringify(body.features) } : {}),
        ...(body.limits !== undefined ? { limitsJson: JSON.stringify(body.limits) } : {}),
      },
    });
    await writeAdminAudit({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      action: 'plan.updated',
      target: `plan:${plan.code}`,
      metadata: { fields: Object.keys(body) },
      ip: ctx.ip,
    });
    revalidatePublicSite();
    return ok(serializePlan(updated));
  });
}

export async function DELETE(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const ctx = await requirePlatformAdmin(request, { write: true });
    const plan = await prisma.plan.findUnique({ where: { id: params.id } });
    if (!plan) throw notFound('套餐不存在');
    if (plan.code === 'FREE') throw conflict('FREE 套餐为基础回退套餐，不可删除');
    const [subCount, orderCount] = await Promise.all([
      prisma.subscription.count({ where: { planCode: plan.code } }),
      prisma.billingOrder.count({ where: { planCode: plan.code } }),
    ]);
    if (subCount + orderCount > 0) {
      throw conflict('该套餐已被订阅或订单引用，无法删除；可将其设为停用');
    }
    await prisma.plan.delete({ where: { id: plan.id } });
    await writeAdminAudit({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      action: 'plan.deleted',
      target: `plan:${plan.code}`,
      metadata: { name: plan.name },
      ip: ctx.ip,
    });
    revalidatePublicSite();
    return ok({ id: plan.id, deleted: true });
  });
}
