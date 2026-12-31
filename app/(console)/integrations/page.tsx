import type { Metadata } from 'next';
import { prisma } from '@/lib/db/prisma';
import { requirePageAuth } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/rbac';
import { PageHeader } from '@/components/domain/page-header';
import { IntegrationsView } from '@/components/domain/integrations-view';
import { AccessDenied } from '@/components/ui/states';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: '集成中心' };

export default async function IntegrationsPage() {
  const auth = await requirePageAuth();
  if (!hasPermission(auth.role, 'integration.write')) {
    return <AccessDenied message="集成中心包含项目 CI Token 与外部系统凭据配置，仅团队 OWNER / ADMIN 可访问。" />;
  }

  const [projects, apps] = await Promise.all([
    prisma.project.findMany({
      where: { teamId: auth.teamId },
      select: { id: true, name: true, key: true },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.application.findMany({
      where: { project: { teamId: auth.teamId } },
      select: { id: true, projectId: true, name: true, platform: true },
      orderBy: { createdAt: 'asc' },
    }),
  ]);

  return (
    <div>
      <PageHeader
        title="集成中心"
        description="生成 CI/CD 接入命令与项目 Token，配置通知机器人与缺陷同步工具。凭据在服务端加密保存，前端仅展示脱敏值。"
      />
      <IntegrationsView projects={projects} apps={apps} canManageToken={hasPermission(auth.role, 'token.manage')} />
    </div>
  );
}
