import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, ok, conflict, badRequest } from '@/lib/api/http';
import { requirePlatformAdmin, writeAdminAudit } from '@/lib/platform-admin';
import { serializePlan } from '@/lib/billing/service';
import { planLimitsSchema as limitsSchema } from '@/lib/billing/access';
import { revalidatePublicSite } from '@/lib/public-revalidation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const planSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z][A-Z0-9_]{1,19}$/, '套餐编码需为 2-20 位大写字母、数字或下划线，且以字母开头'),
  name: z.string().trim().min(2, '套餐名称至少 2 个字符').max(60),
  description: z.string().trim().max(1000).default(''),
  priceMonthly: z.coerce.number().min(0).max(9999999),
  priceYearly: z.coerce.number().min(0).max(9999999),
  currency: z.string().trim().length(3).default('CNY'),
  trialDays: z.coerce.number().int().min(0).max(365).default(0),
  isPublic: z.boolean().default(true),
  isActive: z.boolean().default(true),
  highlight: z.boolean().default(false),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
  features: z.array(z.string().trim().max(160)).max(30).default([]),
  limits: limitsSchema,
});

export async function GET(request: Request) {
  return handle(async () => {
    await requirePlatformAdmin(request);
    const plans = await prisma.plan.findMany({ orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] });
    return ok(plans.map((plan) => serializePlan(plan)));
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const ctx = await requirePlatformAdmin(request, { write: true });
    const body = planSchema.parse(await request.json());
    const existing = await prisma.plan.findUnique({ where: { code: body.code } });
    if (existing) throw conflict('套餐编码已存在');
    if (body.priceYearly > 0 && body.priceMonthly > 0 && body.priceYearly < body.priceMonthly) {
      throw badRequest('年付价格不应低于月付价格');
    }
    const plan = await prisma.plan.create({
      data: {
        code: body.code,
        name: body.name,
        description: body.description,
        priceMonthly: body.priceMonthly,
        priceYearly: body.priceYearly,
        currency: body.currency.toUpperCase(),
        trialDays: body.trialDays,
        isPublic: body.isPublic,
        isActive: body.isActive,
        highlight: body.highlight,
        sortOrder: body.sortOrder,
        featuresJson: JSON.stringify(body.features),
        limitsJson: JSON.stringify(body.limits),
      },
    });
    await writeAdminAudit({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      action: 'plan.created',
      target: `plan:${plan.code}`,
      metadata: { name: plan.name, priceMonthly: body.priceMonthly, priceYearly: body.priceYearly },
      ip: ctx.ip,
    });
    revalidatePublicSite();
    return ok(serializePlan(plan), 201);
  });
}
