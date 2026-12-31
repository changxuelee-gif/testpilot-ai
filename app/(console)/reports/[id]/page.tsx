import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db/prisma';
import { requirePageAuth } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/rbac';
import { getReportForTeam } from '@/lib/reports';
import { Breadcrumbs } from '@/components/domain/page-header';
import { ReportView } from '@/components/domain/report-view';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const auth = await requirePageAuth();
  const report = await getReportForTeam(params.id, auth.teamId);
  return { title: report ? `测试报告｜${report.project.name}` : '测试报告' };
}

export default async function ReportDetailPage({ params }: { params: { id: string } }) {
  const auth = await requirePageAuth();
  const report = await getReportForTeam(params.id, auth.teamId);
  if (!report) notFound();

  const memberships = await prisma.membership.findMany({
    where: { teamId: auth.teamId },
    include: { user: { select: { id: true, name: true, email: true } } },
    orderBy: { createdAt: 'asc' },
  });
  const members = memberships.map((item) => ({
    id: item.user.id,
    name: item.user.name,
    email: item.user.email,
    role: item.role,
  }));
  const canWrite = hasPermission(auth.role, 'defect.write');

  return (
    <div className="space-y-3">
      <Breadcrumbs
        items={[
          { label: '测试报告', href: '/reports' },
          { label: report.task.name },
        ]}
      />
      <ReportView report={report} canWrite={canWrite} members={members} backHref="/reports" />
    </div>
  );
}
