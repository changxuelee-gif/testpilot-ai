import type { Metadata } from 'next';
import Link from 'next/link';
import { CheckCircle2, Clock, AlertTriangle, Radio } from 'lucide-react';
import { Eyebrow, MarketingShell, Section } from '@/components/domain/marketing';
import { prisma } from '@/lib/db/prisma';
import { getSystemHealth } from '@/lib/health';
import { getCategorySettings } from '@/lib/settings';
import { INCIDENT_IMPACT_LABELS, INCIDENT_STATUS_LABELS } from '@/lib/incidents';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: '服务状态',
  description: 'TestPilot AI 平台实时运行状态、组件健康度与历史故障事件公告。',
  alternates: { canonical: '/status' },
};

function ComponentRow({ name, detail, ok }: { name: string; detail: string; ok: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 first:border-t-0">
      <div>
        <div className="text-[13px] font-medium text-ink">{name}</div>
        <div className="mt-0.5 text-[11.5px] text-muted">{detail}</div>
      </div>
      <span
        className={
          ok
            ? 'inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11.5px] text-emerald-200'
            : 'inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11.5px] text-amber-200'
        }
      >
        {ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
        {ok ? '运行正常' : '性能降级 / 已降级运行'}
      </span>
    </div>
  );
}

export default async function StatusPage() {
  const [sla, health, incidents] = await Promise.all([
    getCategorySettings('sla').catch(() => null),
    getSystemHealth().catch(() => null),
    prisma.serviceIncident.findMany({ where: { published: true }, orderBy: { startedAt: 'desc' }, take: 30 }),
  ]);

  if (sla && !sla.statusPageEnabled) {
    return (
      <MarketingShell>
        <Section>
          <Eyebrow>服务状态</Eyebrow>
          <h1 className="text-[28px] font-semibold text-ink">服务状态页暂未开放</h1>
          <p className="mt-3 max-w-2xl text-[13.5px] leading-relaxed text-muted">
            平台管理员已关闭公开状态页展示。如遇服务异常，请登录控制台提交客服工单，我们会依据 SLA 为您尽快处理。
          </p>
          <Link href="/support" className="mt-5 inline-block text-[13px] text-blue-300 hover:text-cyan-300">
            前往客服支持 →
          </Link>
        </Section>
      </MarketingShell>
    );
  }

  const dbOk = Boolean(health?.db.ok);
  const redisConfigured = Boolean(health?.redis.configured);
  const redisOk = redisConfigured ? Boolean(health?.redis.ok) : true;
  const queueMode = health?.queue.mode ?? 'in-process';
  const emailOk = true; // 邮件采用日志回退，不影响主服务
  const activeIncidents = incidents.filter((incident) => incident.status !== 'RESOLVED');
  const history = incidents.filter((incident) => incident.status === 'RESOLVED');
  const allHealthy = dbOk && redisOk;

  return (
    <MarketingShell>
      <div className="border-b border-line bg-sidebar/30">
        <Section className="!py-12">
          <Eyebrow>服务状态</Eyebrow>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <h1 className="text-[30px] font-semibold tracking-[-0.02em] text-ink">平台运行状态</h1>
            <span
              className={
                allHealthy
                  ? 'inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[12px] text-emerald-200'
                  : 'inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-[12px] text-amber-200'
              }
            >
              <Radio className="h-3.5 w-3.5" /> {allHealthy ? '所有核心组件运行正常' : '部分组件降级运行中'}
            </span>
          </div>
          <p className="mt-3 text-[12.5px] text-muted">
            统计时间：{health?.timestamp ? new Date(health.timestamp).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' }) : new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}（Asia/Shanghai）· 可用性目标 {sla?.availabilityTarget || '99.9%'}
          </p>
        </Section>
      </div>

      <Section>
        <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
          <div className="rounded-card border border-line bg-card">
            <div className="border-b border-line px-4 py-3 text-[13px] font-medium text-ink">组件状态</div>
            <ComponentRow name="Web 应用与 API 服务" detail="控制台、官网与业务 API 响应正常" ok={true} />
            <ComponentRow name="数据库（MySQL）" detail={dbOk ? `连接正常，查询延迟约 ${health?.db.latencyMs ?? 0} ms` : '连接异常，正在排查恢复'} ok={dbOk} />
            <ComponentRow
              name="缓存与限流（Redis）"
              detail={redisConfigured ? (redisOk ? `连接正常，延迟约 ${health?.redis.latencyMs ?? 0} ms` : '连接异常，已回退到进程内限流') : '未配置独立 Redis，使用进程内限流回退'}
              ok={redisOk}
            />
            <ComponentRow
              name="测试执行队列"
              detail={queueMode === 'redis' ? 'BullMQ + Redis Worker 正常调度' : '未配置 Redis 队列，使用进程内串行队列'}
              ok={true}
            />
            <ComponentRow
              name="邮件通知通道"
              detail={health?.email.realConfigured ? `已配置 ${health.email.provider} 投递` : '未配置真实邮件通道时记录日志并回退，不影响业务操作'}
              ok={emailOk}
            />
          </div>

          <div className="rounded-card border border-line bg-card">
            <div className="border-b border-line px-4 py-3 text-[13px] font-medium text-ink">当前活动事件</div>
            <div className="p-4">
              {activeIncidents.length === 0 ? (
                <div className="flex items-center gap-2 text-[13px] text-emerald-200">
                  <CheckCircle2 className="h-4 w-4" /> 当前无进行中的故障或维护事件
                </div>
              ) : (
                <ul className="space-y-3">
                  {activeIncidents.map((incident) => (
                    <li key={incident.id} className="rounded-control border border-amber-500/25 bg-amber-500/5 p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[13px] font-medium text-ink">{incident.title}</span>
                        <span className="rounded-full border border-amber-500/30 px-2 py-0.5 text-[11px] text-amber-200">
                          {INCIDENT_STATUS_LABELS[incident.status] || incident.status}
                        </span>
                        <span className="text-[11px] text-muted">影响：{INCIDENT_IMPACT_LABELS[incident.impact] || incident.impact}</span>
                      </div>
                      <p className="mt-1.5 whitespace-pre-line text-[12.5px] leading-relaxed text-slate-300">{incident.body}</p>
                      <p className="mt-1.5 text-[11px] text-slate-500">
                        开始时间：{incident.startedAt.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>

        <h2 className="mt-10 text-[18px] font-semibold text-ink">历史事件</h2>
        <div className="mt-3 rounded-card border border-line bg-card">
          {history.length === 0 ? (
            <div className="flex items-center gap-2 p-4 text-[13px] text-muted">
              <Clock className="h-4 w-4" /> 暂无已归档的历史事件
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {history.map((incident) => {
                let components: string[] = [];
                try {
                  const parsed = JSON.parse(incident.componentsJson);
                  if (Array.isArray(parsed)) components = parsed.map(String);
                } catch {
                  components = [];
                }
                return (
                  <li key={incident.id} className="p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[13.5px] font-medium text-ink">{incident.title}</span>
                      <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-200">已恢复</span>
                      {components.length > 0 ? <span className="text-[11.5px] text-muted">涉及：{components.join('、')}</span> : null}
                    </div>
                    <p className="mt-1.5 whitespace-pre-line text-[12.5px] leading-relaxed text-slate-300">{incident.body}</p>
                    <p className="mt-1.5 text-[11px] text-slate-500">
                      {incident.startedAt.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })} —{' '}
                      {incident.resolvedAt ? incident.resolvedAt.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' }) : '恢复时间待确认'}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <p className="mt-4 text-[12px] text-muted">
          如需了解响应时限承诺，请查看{' '}
          <Link href="/sla" className="text-blue-300 hover:text-cyan-300">
            SLA 与服务等级
          </Link>
          ；需要协助请前往控制台「支持与 SLA」提交工单。
        </p>
      </Section>
    </MarketingShell>
  );
}
