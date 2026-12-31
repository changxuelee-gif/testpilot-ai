import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getReportByShareToken } from '@/lib/reports';
import { ReportView } from '@/components/domain/report-view';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: { token: string } }): Promise<Metadata> {
  const report = await getReportByShareToken(params.token);
  if (!report) return { title: '报告不存在 - TestPilot AI', robots: { index: false, follow: false } };
  return {
    title: `质量测试报告｜${report.project.name} - TestPilot AI`,
    description: `TestPilot AI 公开只读测试报告：${report.project.name} 质量分 ${report.score.toFixed(1)}，通过率 ${report.summary.passRate.toFixed(1)}%，覆盖功能、性能稳定性、UI 兼容性、接口与安全隐私五类结果。`,
    robots: { index: false, follow: false },
  };
}

export default async function SharedReportPage({ params }: { params: { token: string } }) {
  const report = await getReportByShareToken(params.token);
  if (!report) notFound();

  return (
    <div className="min-h-screen bg-canvas">
      <header className="border-b border-line bg-sidebar/80 print:hidden">
        <div className="mx-auto flex max-w-console items-center justify-between gap-3 px-4 py-3">
          <Link href="/" className="flex items-center gap-2 text-[14px] font-semibold text-ink">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-brand/40 bg-brand/15 text-[12px] font-bold text-brand-cyan">TP</span>
            TestPilot AI
            <span className="ml-1 rounded-full border border-line px-2 py-0.5 text-[11px] font-normal text-muted">公开报告</span>
          </Link>
          <div className="flex items-center gap-3 text-[12.5px] print:hidden">
            <Link href="/" className="text-muted hover:text-ink">产品首页</Link>
            <Link href="/register" className="text-brand-cyan hover:text-blue-200">免费试用</Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-console px-4 py-5">
        <ReportView report={report} publicView exportBase={`/api/share/reports/${params.token}/export`} />
        <p className="mt-6 text-center text-[11.5px] text-muted">
          本报告由 TestPilot AI 生成并通过只读分享链接公开，仅包含本次任务报告数据，不暴露团队其他项目信息。
        </p>
      </main>
    </div>
  );
}
