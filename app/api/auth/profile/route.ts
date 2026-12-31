import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, ok, badRequest } from '@/lib/api/http';
import { requireAuth } from '@/lib/auth/context';
import { verifyPassword, hashPassword } from '@/lib/auth/password';
import { NOTIFICATION_EVENTS } from '@/lib/constants';
import { writeAudit } from '@/lib/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const profileSchema = z.object({
  name: z.string().trim().min(2, '姓名至少 2 个字符').max(40, '姓名最多 40 个字符').optional(),
  notifyEmail: z.boolean().optional(),
  notifyEvents: z.array(z.enum(NOTIFICATION_EVENTS)).max(12).optional(),
  currentPassword: z.string().min(1).optional(),
  newPassword: z
    .string()
    .min(8, '新密码至少 8 位')
    .max(72, '新密码最多 72 位')
    .regex(/[A-Za-z]/, '新密码需包含字母')
    .regex(/\d/, '新密码需包含数字')
    .optional(),
});

export async function PATCH(request: Request) {
  return handle(async () => {
    const auth = await requireAuth(request);
    const body = profileSchema.parse(await request.json());

    const data: Record<string, unknown> = {};
    if (body.name !== undefined) data.name = body.name;
    if (body.notifyEmail !== undefined) data.notifyEmail = body.notifyEmail;
    if (body.notifyEvents !== undefined) data.notifyEventsJson = JSON.stringify(body.notifyEvents);

    if (body.newPassword) {
      if (!body.currentPassword) throw badRequest('修改密码需要提供当前密码');
      const current = await prisma.user.findUnique({ where: { id: auth.user.id } });
      if (!current) throw badRequest('用户不存在');
      const okPassword = await verifyPassword(body.currentPassword, current.passwordHash);
      if (!okPassword) throw badRequest('当前密码不正确');
      data.passwordHash = await hashPassword(body.newPassword);
    }

    const updated = await prisma.user.update({
      where: { id: auth.user.id },
      data,
      select: { id: true, email: true, name: true, avatarUrl: true, notifyEmail: true, notifyEventsJson: true },
    });
    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: body.newPassword ? 'user.password_changed' : 'user.profile_updated',
      target: `user:${auth.user.id}`,
      metadata: { fields: Object.keys(body).filter((key) => key !== 'currentPassword' && key !== 'newPassword') },
    });
    return ok(updated);
  });
}
