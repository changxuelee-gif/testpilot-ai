import type { Metadata } from 'next';
import Link from 'next/link';
import { Clock, Headphones, ShieldCheck } from 'lucide-react';
import { CtaBanner, Eyebrow, MarketingShell, Section } from '@/components/domain/marketing';
import { getCategorySettings } from '@/lib/settings';
import {
  PRIORITY_LABELS,
  TICKET_PRIORITIES,
  formatDurationMinutes,
  responseMinutes,
  resolveMinutes,
} from '@/lib/sla';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'SLA 与服务等级',
  description: 'TestPilot AI 服务可用性目标、支持渠道、工单响应与解决时限承诺及满意度评价机制。',
  alternates: { canonical: '/sla' },
};

export default async function SlaPage() {
  const [sla, general] = await Promise.all([
    getCategorySettings('sla').catch(() => null),
    getCategorySettings('general').catch(() => null),
  ]);
  const settings = sla;
  const rows = settings ? TICKET_PRIORITIES.map((priority) => ({
    priority,
    label: PRIORITY_LABELS[priority],
    response: formatDurationMinutes(responseMinutes(settings, priority)),
    resolve: formatDurationMinutes(resolveMinutes(settings, priority)),
  })) : [];

  return (
    <MarketingShell>
      <div className="border-b border-line bg-sidebar/30">
        <Section className="!py-12 sm:!py-16">
          <Eyebrow>服务等级协议</Eyebrow>
          <h1 className="max-w-4xl text-[30px] font-semibold leading-tight tracking-[-0.03em] text-ink sm:text-[38px]">
            服务可用性目标与支持响应承诺
          </h1>
          <p className="mt-4 max-w-3xl text-[14px] leading-relaxed text-slate-300">
            本页面展示平台当前生效的服务等级目标（SLA）与客服工单流程。正式商业合同中的定制 SLA 以双方签署的协议为准。
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <div className="rounded-card border border-line bg-card p-4">
              <ShieldCheck className="h-4 w-4 text-cyan-300" />
              <div className="mt-2 text-[12px] text-muted">月度可用性目标</div>
              <div className="mt-1 text-[22px] font-semibold text-ink">{settings?.availabilityTarget || '99.9%'}</div>
              <div className="mt-1 text-[11.5px] text-slate-500">按自然月统计核心 Web 服务与 API</div>
            </div>
            <div className="rounded-card border border-line bg-card p-4">
              <Clock className="h-4 w-4 text-cyan-300" />
              <div className="mt-2 text-[12px] text-muted">支持服务时间</div>
              <div className="mt-1 text-[15px] font-semibold text-ink">{settings?.supportHours || '工作日 9:00-18:00（Asia/Shanghai）'}</div>
              <div className="mt-1 text-[11.5px] text-slate-500">紧急故障支持可 7×24 提交工单</div>
            </div>
            <div className="rounded-card border border-line bg-card p-4">
              <Headphones className="h-4 w-4 text-cyan-300" />
              <div className="mt-2 text-[12px] text-muted">支持渠道</div>
              <div className="mt-1 space-y-0.5 text-[12.5px] text-slate-300">
                <div>控制台客服工单（推荐）</div>
                {general?.supportEmail ? <div>客服邮箱：{general.supportEmail}</div> : <div>客服邮箱：以站点公布为准</div>}
                {general?.servicePhone ? <div>服务热线：{general.servicePhone}</div> : null}
              </div>
            </div>
          </div>
        </Section>
      </div>

      <Section>
        <h2 className="text-[20px] font-semibold text-ink">工单响应与解决时限</h2>
        <p className="mt-2 text-[13px] text-muted">时限自工单创建时间起算，响应时间指人工客服首次回复（含内部处理说明）的时间。</p>
        <div className="mt-4 overflow-hidden rounded-card border border-line">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-sidebar/60 text-[12px] text-muted">
              <tr>
                <th className="px-4 py-2.5 font-medium">优先级</th>
                <th className="px-4 py-2.5 font-medium">首次响应时限</th>
                <th className="px-4 py-2.5 font-medium">解决 / 临时替代方案时限</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.priority} className="border-t border-line">
                  <td className="px-4 py-3 font-medium text-ink">{row.label}</td>
                  <td className="px-4 py-3 text-slate-300">{row.response}</td>
                  <td className="px-4 py-3 text-slate-300">{row.resolve}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-5 space-y-2 text-[13px] leading-relaxed text-slate-300">
          <p>• 优先级的建议：紧急＝核心功能不可用或业务中断；高＝主要功能受阻且无替代方案；普通＝一般使用问题；低＝咨询、建议与优化需求。</p>
          <p>• 用户可在控制台「支持与 SLA」中创建工单、回复对话、查看 SLA 状态，工单解决后可进行 1-5 星满意度评价。</p>
          <p>• 若工单超出响应或解决时限，系统会标记逾期并在管理后台高亮提醒，平台管理员优先处理。</p>
          {settings?.policyNote ? <p>• {settings.policyNote}</p> : null}
          <p>
            • 服务状态与历史事件见{' '}
            <Link href="/status" className="text-blue-300 hover:text-cyan-300">
              服务状态页
            </Link>
            ；商业合作与定制 SLA 可通过客服工单或邮件联系销售。
          </p>
        </div>
        <CtaBanner title="遇到问题？提交工单，按 SLA 跟踪处理进度" />
      </Section>
    </MarketingShell>
  );
}
