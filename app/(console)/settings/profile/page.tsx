import type { Metadata } from 'next';
import { prisma } from '@/lib/db/prisma';
import { requirePageAuth } from '@/lib/auth/context';
import { parseJson } from '@/lib/api/http';
import { formatDate } from '@/lib/format';
import { PageHeader } from '@/components/domain/page-header';
import { RoleBadge } from '@/components/domain/status-badge';
import { ProfileForm } from '@/components/domain/profile-form';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: '个人资料' };

export default async function ProfilePage() {
  const auth = await requirePageAuth();
  const user = await prisma.user.findUnique({
    where: { id: auth.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      notifyEmail: true,
      notifyEventsJson: true,
      createdAt: true,
    },
  });

  if (!user) {
    return <PageHeader title="个人资料" description="当前登录用户不存在，请重新登录。" />;
  }

  const notifyEvents = parseJson<string[]>(user.notifyEventsJson, ['task.completed', 'defect.assigned']);

  return (
    <div>
      <PageHeader
        title="个人资料"
        description="管理个人姓名、通知偏好与登录密码。个人资料在团队间共享，角色与团队成员关系由团队所有者或管理员维护。"
        meta={
          <>
            <RoleBadge role={auth.role} />
            <span className="text-[12px] text-muted">当前团队：{auth.team.name}</span>
            <span className="text-[12px] text-muted">注册时间：{formatDate(user.createdAt)}</span>
          </>
        }
      />
      <ProfileForm
        initialName={user.name}
        email={user.email}
        initialNotifyEmail={user.notifyEmail}
        initialNotifyEvents={Array.isArray(notifyEvents) ? notifyEvents : []}
      />
    </div>
  );
}
