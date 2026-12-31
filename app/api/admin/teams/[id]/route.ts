import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, ok, notFound } from '@/lib/api/http';
import { requirePlatformAdmin, writeAdminAudit } from '@/lib/platform-admin';
import { addMonths } from '@/lib/billing/service';
import { serializeSubscription } from '@/lib/billing/serialize';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const patchSchema = z.object({
  name: z.string().trim().min(2, '团队名称至少 2 个字符').max(60).optional(),
  planCode: z.string().trim().min(1).max(40).optional(),
});

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const ctx = await requirePlatformAdmin(request, { write: true });
    const body = patchSchema.parse(await request.json());
    const team = await prisma.team.findUnique({ where: { id: params.id } });
    if (!team) throw notFound('团队不存在');

    if (body.planCode) {
      const plan = await prisma.plan.findUnique({ where: { code: body.planCode } });
      if (!plan) throw notFound('目标套餐不存在');
      const now = new Date();
      await prisma.$transaction(async (tx) => {
        await tx.team.update({ where: { id: team.id }, data: { ...(body.name !== undefined ? { name: body.name } : {}), plan: plan.code } });
        const existing = await tx.subscription.findFirst({ where: { teamId: team.id }, orderBy: { createdAt: 'desc' } });
        const cycle = existing?.billingCycle || 'MONTHLY';
        const periodEnd = plan.code === 'FREE' ? null : addMonths(now, cycle === 'YEARLY' ? 12 : 1);
        if (existing) {
          await tx.subscription.update({
            where: { id: existing.id },
            data: {
              planCode: plan.code,
              status: 'ACTIVE',
              billingCycle: cycle,
              currentPeriodStart: now,
              currentPeriodEnd: periodEnd,
              trialEndsAt: null,
              cancelAtPeriodEnd: false,
            },
          });
        } else {
          await tx.subscription.create({
            data: {
              teamId: team.id,
              planCode: plan.code,
              status: 'ACTIVE',
              billingCycle: 'MONTHLY',
              startedAt: now,
              currentPeriodStart: now,
              currentPeriodEnd: plan.code === 'FREE' ? null : addMonths(now, 1),
              createdBy: ctx.user.id,
            },
          });
        }
      });
    } else if (body.name !== undefined) {
      await prisma.team.update({ where: { id: team.id }, data: { name: body.name } });
    }

    const updated = await prisma.team.findUnique({
      where: { id: team.id },
      include: {
        owner: { select: { id: true, name: true, email: true } },
        _count: { select: { memberships: true, projects: true } },
        subscriptions: { orderBy: { createdAt: 'desc' }, take: 1, include: { plan: true } },
      },
    });
    if (!updated) throw notFound('团队不存在');
    await writeAdminAudit({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      action: body.planCode ? 'team.plan_changed' : 'team.updated',
      target: `team:${team.id}`,
      metadata: { from: { name: team.name, plan: team.plan }, fields: body },
      ip: ctx.ip,
    });
    return ok({
      id: updated.id,
      name: updated.name,
      slug: updated.slug,
      plan: updated.plan,
      owner: updated.owner,
      memberCount: updated._count.memberships,
      projectCount: updated._count.projects,
      subscription: serializeSubscription(updated.subscriptions[0] || null),
      createdAt: updated.createdAt.toISOString(),
    });
  });
}
