import type { Metadata } from 'next';
import { prisma } from '@/lib/db/prisma';
import { requirePageAuth } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/rbac';
import { PageHeader } from '@/components/domain/page-header';
import { TeamSettings, type TeamMemberItem } from '@/components/domain/team-settings';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: '团队与成员' };

export default async function TeamSettingsPage() {
  const auth = await requirePageAuth();
  const [team, memberships] = await Promise.all([
    prisma.team.findUnique({
      where: { id: auth.teamId },
      include: { _count: { select: { projects: true, memberships: true } } },
    }),
    prisma.membership.findMany({
      where: { teamId: auth.teamId },
      include: { user: { select: { id: true, name: true, email: true, avatarUrl: true, createdAt: true } } },
      orderBy: { createdAt: 'asc' },
    }),
  ]);

  if (!team) {
    return (
      <PageHeader
        title="团队与成员"
        description="当前会话对应的团队已不存在，请切换到其他团队或重新登录。"
      />
    );
  }

  const members: TeamMemberItem[] = memberships.map((member) => ({
    id: member.id,
    userId: member.userId,
    role: member.role,
    createdAt: member.createdAt.toISOString(),
    user: {
      id: member.user.id,
      name: member.user.name,
      email: member.user.email,
      avatarUrl: member.user.avatarUrl,
      createdAt: member.user.createdAt.toISOString(),
    },
  }));

  return (
    <div>
      <PageHeader
        title="团队与成员"
        description="管理团队名称、成员与角色。OWNER / ADMIN 可邀请成员、调整角色与移除成员；所有业务数据按团队隔离。"
        meta={
          <span className="text-[12px] text-muted">
            当前团队：{team.name} · 共 {team._count.memberships} 位成员
          </span>
        }
      />
      <TeamSettings
        team={{
          id: team.id,
          name: team.name,
          slug: team.slug,
          plan: team.plan,
          ownerId: team.ownerId,
          projectCount: team._count.projects,
        }}
        initialMembers={members}
        currentUserId={auth.user.id}
        currentRole={auth.role}
        canManage={hasPermission(auth.role, 'team.manage')}
      />
    </div>
  );
}
