import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, ok, notFound, badRequest } from '@/lib/api/http';
import { requirePlatformAdmin, writeAdminAudit } from '@/lib/platform-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const patchSchema = z.object({
  name: z.string().trim().min(2).max(40).optional(),
  isActive: z.boolean().optional(),
  isPlatformAdmin: z.boolean().optional(),
  emailVerified: z.boolean().optional(),
});

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const ctx = await requirePlatformAdmin(request, { write: true });
    const body = patchSchema.parse(await request.json());
    const user = await prisma.user.findUnique({ where: { id: params.id } });
    if (!user) throw notFound('用户不存在');
    if (user.id === ctx.user.id) {
      if (body.isActive === false) throw badRequest('不能停用当前登录的管理员账号');
      if (body.isPlatformAdmin === false) throw badRequest('不能取消当前登录账号的平台管理员权限');
    }
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
        ...(body.isPlatformAdmin !== undefined ? { isPlatformAdmin: body.isPlatformAdmin } : {}),
        ...(body.emailVerified !== undefined ? { emailVerifiedAt: body.emailVerified ? new Date() : null } : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        isActive: true,
        isPlatformAdmin: true,
        emailVerifiedAt: true,
        lastLoginAt: true,
        createdAt: true,
      },
    });
    await writeAdminAudit({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      action: 'user.updated',
      target: `user:${user.id}`,
      metadata: { email: user.email, fields: body, ...(body.isActive !== undefined ? { isActive: body.isActive } : {}) },
      ip: ctx.ip,
    });
    return ok({ ...updated, emailVerified: Boolean(updated.emailVerifiedAt), emailVerifiedAt: updated.emailVerifiedAt?.toISOString() ?? null });
  });
}
