import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, ok, badRequest, conflict, notFound } from '@/lib/api/http';
import { requireAuth } from '@/lib/auth/context';
import { writeAudit } from '@/lib/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const patchSchema = z.object({
  role: z.enum(['ADMIN', 'TESTER', 'VIEWER']).optional(),
});

export async function PATCH(request: Request, { params }: { params: { id: string; memberId: string } }) {
  return handle(async () => {
    const auth = await requireAuth(request, { permission: 'team.manage' });
    if (params.id !== auth.teamId) throw notFound('团队不存在或不属于当前会话');
    const membership = await prisma.membership.findFirst({ where: { id: params.memberId, teamId: auth.teamId } });
    if (!membership) throw notFound('成员不存在');
    if (membership.role === 'OWNER') throw badRequest('不能修改团队所有者的角色');
    if (membership.userId === auth.user.id) throw badRequest('不能修改自己的角色，请联系团队所有者');
    const body = patchSchema.parse(await request.json());
    if (!body.role) throw badRequest('请选择要修改的角色');
    const updated = await prisma.membership.update({ where: { id: membership.id }, data: { role: body.role } });
    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: 'member.role_changed',
      target: `user:${membership.userId}`,
      metadata: { from: membership.role, to: body.role },
    });
    return ok({ id: updated.id, userId: updated.userId, role: updated.role });
  });
}

export async function DELETE(request: Request, { params }: { params: { id: string; memberId: string } }) {
  return handle(async () => {
    const auth = await requireAuth(request, { permission: 'team.manage' });
    if (params.id !== auth.teamId) throw notFound('团队不存在或不属于当前会话');
    const membership = await prisma.membership.findFirst({ where: { id: params.memberId, teamId: auth.teamId } });
    if (!membership) throw notFound('成员不存在');
    if (membership.role === 'OWNER') throw conflict('不能移除团队所有者');
    if (membership.userId === auth.user.id) throw badRequest('不能移除自己');
    await prisma.membership.delete({ where: { id: membership.id } });
    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: 'member.removed',
      target: `user:${membership.userId}`,
      metadata: { role: membership.role },
    });
    return ok({ removed: true, id: membership.id });
  });
}
