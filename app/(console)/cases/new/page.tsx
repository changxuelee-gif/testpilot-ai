import type { Metadata } from 'next';
import Link from 'next/link';
import { prisma } from '@/lib/db/prisma';
import { requirePageAuth } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/rbac';
import { parseConfig } from '@/lib/app-config';
import { AccessDenied } from '@/components/ui/states';
import { Breadcrumbs } from '@/components/domain/page-header';
import { CaseStudio } from '@/components/domain/case-studio';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: '新建用例' };

export default async function NewCasePage({
  searchParams,
}: {
  searchParams: { projectId?: string; applicationId?: string; tab?: string; mode?: string };
}) {
  const auth = await requirePageAuth();
  if (!hasPermission(auth.role, 'asset.write')) {
    return (
      <div className="space-y-4">
        <h1 className="page-title">新建用例</h1>
        <AccessDenied message="当前角色为只读成员，无法创建或修改测试用例。如需编辑权限，请联系团队管理员调整角色。" />
        <Link href="/cases" className="link text-[13px]">
          返回用例列表
        </Link>
      </div>
    );
  }

  const [projects, apps] = await Promise.all([
    prisma.project.findMany({ where: { teamId: auth.teamId }, select: { id: true, name: true, key: true }, orderBy: { createdAt: 'asc' } }),
    prisma.application.findMany({
      where: { project: { teamId: auth.teamId } },
      select: { id: true, projectId: true, name: true, platform: true, baseUrl: true, configJson: true },
      orderBy: { name: 'asc' },
    }),
  ]);

  if (projects.length === 0) {
    return (
      <div className="space-y-4">
        <h1 className="page-title">新建用例</h1>
        <div className="console-card p-6 text-[13px] text-muted">
          当前团队还没有项目。请先{' '}
          <Link href="/projects?create=1" className="link">
            创建项目
          </Link>{' '}
          并添加应用资产后再创建用例。
        </div>
      </div>
    );
  }

  const projectId = projects.find((item) => item.id === searchParams.projectId)?.id || projects[0].id;
  const scopedApps = apps.filter((app) => app.projectId === projectId);
  const applicationId = scopedApps.find((app) => app.id === searchParams.applicationId)?.id || '';
  const defaultTab = searchParams.tab === 'import' ? 'import' : searchParams.tab === 'manual' || searchParams.mode === 'manual' ? 'manual' : 'ai';

  return (
    <div className="space-y-4">
      <Breadcrumbs items={[{ label: '测试用例', href: '/cases' }, { label: '新建用例' }]} />
      <div>
        <h1 className="text-[24px] font-semibold leading-tight tracking-[-0.01em] text-ink">新建用例</h1>
        <p className="mt-1 text-[13px] text-muted">支持 AI 生成草案后审核入库、手工步骤编排与 CSV / JSON 批量导入。</p>
      </div>
      <CaseStudio
        projects={projects}
        apps={apps.map((app) => {
          const config = parseConfig(app.configJson);
          return {
            id: app.id,
            projectId: app.projectId,
            name: app.name,
            platform: app.platform,
            baseUrl: app.baseUrl,
            openapiSourceUrl: config.openapi?.sourceUrl || null,
            openapiOperations: config.openapi?.operationCount || 0,
          };
        })}
        initialProjectId={projectId}
        initialApplicationId={applicationId}
        defaultTab={defaultTab}
      />
    </div>
  );
}
