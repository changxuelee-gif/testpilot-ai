import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, list, ok, badRequest, conflict, notFound } from '@/lib/api/http';
import { requireAuth } from '@/lib/auth/context';
import { hashPassword } from '@/lib/auth/password';
import { writeAudit } from '@/lib/audit';
import { assertQuota } from '@/lib/billing/quota';
import { sendTemplateEmail, appUrl } from '@/lib/email/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const auth = await requireAuth(request);
    if (params.id !== auth.teamId) throw notFound('团队不存在或无权访问');
    const members = await prisma.membership.findMany({
      where: { teamId: auth.teamId },
      include: { user: { select: { id: true, name: true, email: true, avatarUrl: true, createdAt: true } } },
      orderBy: { createdAt: 'asc' },
    });
    const data = members.map((member) => ({
      id: member.id,
      userId: member.userId,
      role: member.role,
      createdAt: member.createdAt.toISOString(),
      user: member.user,
    }));
    return list(data, data.length, 1, data.length || 1);
  });
}

const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().email('请输入有效邮箱'),
  name: z.string().trim().min(2, '姓名至少 2 个字符').max(40).optional(),
  role: z.enum(['ADMIN', 'TESTER', 'VIEWER']).default('TESTER'),
  password: z
    .string()
    .min(8, '初始密码至少 8 位')
    .max(72)
    .regex(/[A-Za-z]/, '初始密码需包含字母')
    .regex(/\d/, '初始密码需包含数字')
    .optional(),
});

export async function POST(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const auth = await requireAuth(request, { permission: 'team.manage' });
    if (params.id !== auth.teamId) throw notFound('团队不存在或不属于当前会话');
    const body = inviteSchema.parse(await request.json());
    await assertQuota(auth.teamId, 'members');

    let user = await prisma.user.findUnique({ where: { email: body.email } });
    const isNewUser = !user;
    if (user) {
      const existing = await prisma.membership.findUnique({
        where: { teamId_userId: { teamId: auth.teamId, userId: user.id } },
      });
      if (existing) throw conflict('该用户已是团队成员');
    } else {
      if (!body.name) throw badRequest('新用户需要填写姓名');
      if (!body.password) throw badRequest('新用户需要设置初始密码（至少 8 位，包含字母与数字）');
      user = await prisma.user.create({
        data: {
          email: body.email,
          name: body.name,
          passwordHash: await hashPassword(body.password),
          emailVerifiedAt: new Date(),
        },
      });
    }

    const membership = await prisma.membership.create({
      data: { teamId: auth.teamId, userId: user.id, role: body.role },
      include: { user: { select: { id: true, name: true, email: true, avatarUrl: true, createdAt: true } } },
    });
    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: 'member.invited',
      target: `user:${user.id}`,
      metadata: { email: user.email, role: body.role, isNewUser },
    });
    const team = await prisma.team.findUnique({ where: { id: auth.teamId }, select: { name: true } });
    sendTemplateEmail('team_invite', user.email, {
      inviter: auth.user.name,
      email: user.email,
      teamName: team?.name || '团队',
      role: body.role,
      url: appUrl('/login'),
    }).catch(() => undefined);
    return ok(
      {
        id: membership.id,
        userId: membership.userId,
        role: membership.role,
        createdAt: membership.createdAt.toISOString(),
        user: membership.user,
      },
      201,
    );
  });
}
