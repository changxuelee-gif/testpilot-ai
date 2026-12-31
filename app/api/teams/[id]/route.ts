import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, ok, notFound } from '@/lib/api/http';
import { requireAuth } from '@/lib/auth/context';
import { writeAudit } from '@/lib/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const schema = z.object({ name: z.string().trim().min(2, '团队名称至少 2 个字符').max(40) });

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const auth = await requireAuth(request, { permission: 'team.manage' });
    if (params.id !== auth.teamId) throw notFound('团队不存在或不属于当前会话');
    const body = schema.parse(await request.json());
    const team = await prisma.team.update({ where: { id: auth.teamId }, data: { name: body.name } });
    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: 'team.updated',
      target: `team:${auth.teamId}`,
      metadata: { name: body.name },
    });
    return ok({ id: team.id, name: team.name, slug: team.slug, plan: team.plan, ownerId: team.ownerId });
  });
}
