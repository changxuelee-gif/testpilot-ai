import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { buttonVariants } from '@/components/ui/button';
import { ArticleMeta, CtaBanner, Eyebrow, MarketingShell, Section } from '@/components/domain/marketing';
import { prisma } from '@/lib/db/prisma';
import { DEFAULT_PLANS, parseLimits, formatLimit, QUOTA_LABELS, type PlanLimits } from '@/lib/billing/defaults';
import { getCategorySettings } from '@/lib/settings';

const TITLE = '定价与套餐';
const DESCRIPTION =
  'TestPilot AI 提供免费版、团队版、商业版与企业版，按团队订阅，支持按月或按年付费、试用期、配额限制、订单与发票流程。';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/pricing' },
};

interface PricingPlan {
  code: string;
  name: string;
  description: string;
  priceMonthly: number;
  priceYearly: number;
  currency: string;
  trialDays: number;
  highlight: boolean;
  features: string[];
  limits: PlanLimits;
}

async function loadPlans(): Promise<PricingPlan[]> {
  try {
    const plans = await prisma.plan.findMany({ where: { isPublic: true, isActive: true }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] });
    if (plans.length > 0) {
      return plans.map((plan) => {
        let features: string[] = [];
        try {
          const parsed = JSON.parse(plan.featuresJson);
          if (Array.isArray(parsed)) features = parsed.map(String);
        } catch {
          features = [];
        }
        return {
          code: plan.code,
          name: plan.name,
          description: plan.description,
          priceMonthly: Number(plan.priceMonthly),
          priceYearly: Number(plan.priceYearly),
          currency: plan.currency,
          trialDays: plan.trialDays,
          highlight: plan.highlight,
          features,
          limits: parseLimits(plan.limitsJson),
        };
      });
    }
  } catch {
    // 数据库不可用时回退到默认套餐定义
  }
  return DEFAULT_PLANS.filter((plan) => plan.isPublic).map((plan) => ({
    code: plan.code,
    name: plan.name,
    description: plan.description,
    priceMonthly: plan.priceMonthly,
    priceYearly: plan.priceYearly,
    currency: plan.currency,
    trialDays: plan.trialDays,
    highlight: Boolean(plan.highlight),
    features: plan.features,
    limits: plan.limits,
  }));
}

function currencySymbol(currency: string) {
  return currency === 'USD' ? '$' : '¥';
}

export default async function PricingPage() {
  const [plans, billing, general] = await Promise.all([
    loadPlans(),
    getCategorySettings('billing').catch(() => null),
    getCategorySettings('general').catch(() => null),
  ]);
  const salesEmail = general?.salesEmail || '';
  return (
    <MarketingShell>
      <div className="border-b border-line bg-sidebar/30">
        <Section className="!py-12 sm:!py-16">
          <Eyebrow>定价</Eyebrow>
          <h1 className="max-w-4xl text-[30px] font-semibold leading-tight tracking-[-0.03em] text-ink sm:text-[38px]">
            免费起步，按团队规模平滑升级
          </h1>
          <p className="mt-4 max-w-3xl text-[14px] leading-relaxed text-slate-300">{DESCRIPTION}</p>
          <div className="mt-4 flex flex-wrap gap-2 text-[12px] text-muted">
            <span className="rounded-full border border-line bg-card px-2.5 py-1">支持按月 / 按年订阅</span>
            <span className="rounded-full border border-line bg-card px-2.5 py-1">
              新付费套餐试用期：{billing?.trialDays ?? 14} 天
            </span>
            <span className="rounded-full border border-line bg-card px-2.5 py-1">支持对公转账与发票开具</span>
            {billing?.onlinePaymentEnabled ? (
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-emerald-200">支持在线支付</span>
            ) : (
              <span className="rounded-full border border-line bg-card px-2.5 py-1">当前采用线下转账 + 管理员确认开通</span>
            )}
          </div>
        </Section>
      </div>

      <Section>
        <div className={cn('grid gap-4', plans.length <= 3 ? 'lg:grid-cols-3' : 'md:grid-cols-2 xl:grid-cols-4')}>
          {plans.map((plan) => {
            const isFree = plan.code === 'FREE' || (plan.priceMonthly === 0 && plan.priceYearly === 0 && plan.trialDays === 0 && plan.code === 'FREE');
            const isEnterprise = plan.code === 'ENTERPRISE' || (plan.priceMonthly === 0 && plan.priceYearly === 0 && plan.trialDays > 0);
            const symbol = currencySymbol(plan.currency);
            const priceMain = isFree ? '¥0' : isEnterprise ? '联系咨询' : `${symbol}${plan.priceMonthly}`;
            const unit = isFree ? '永久免费' : isEnterprise ? '按需定制 / 私有化' : '每月 / 每团队';
            const yearlyHint = !isFree && !isEnterprise && plan.priceYearly > 0 ? `年付 ${symbol}${plan.priceYearly} / 年` : '';
            const href = isEnterprise ? (salesEmail ? `mailto:${salesEmail}?subject=${encodeURIComponent('企业版咨询')}` : '/register') : '/register';
            const cta = isEnterprise ? (salesEmail ? '联系销售咨询' : '注册后联系销售') : isFree ? '免费注册' : '注册并升级';
            return (
              <div
                key={plan.code}
                className={cn('flex flex-col rounded-card border bg-card p-5', plan.highlight ? 'border-brand/50 shadow-panel' : 'border-line')}
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[16px] font-semibold text-ink">{plan.name}</h2>
                  {plan.highlight ? (
                    <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[11px] text-cyan-200">推荐</span>
                  ) : plan.trialDays > 0 && !isFree ? (
                    <span className="rounded-full border border-line bg-sidebar/70 px-2 py-0.5 text-[11px] text-muted">含 {plan.trialDays} 天试用</span>
                  ) : null}
                </div>
                <div className="mt-4 flex items-baseline gap-1.5">
                  <span className="text-[28px] font-semibold tracking-[-0.02em] tabular-nums text-ink">{priceMain}</span>
                  <span className="text-[12px] text-muted">{unit}</span>
                </div>
                {yearlyHint ? <p className="mt-1 text-[11.5px] text-slate-400">{yearlyHint}</p> : null}
                <p className="mt-2 text-[12.5px] leading-relaxed text-muted">{plan.description}</p>
                <div className="mt-4 grid grid-cols-2 gap-1.5 text-[11.5px] text-slate-300">
                  {(Object.keys(QUOTA_LABELS) as Array<keyof PlanLimits>).map((key) => (
                    <div key={key} className="rounded-control border border-line bg-sidebar/40 px-2 py-1">
                      <span className="text-slate-500">{QUOTA_LABELS[key]}：</span>
                      {formatLimit(plan.limits[key])}
                    </div>
                  ))}
                </div>
                <ul className="mt-4 flex-1 space-y-2">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2 text-[12.5px] leading-relaxed text-slate-300">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" /> {feature}
                    </li>
                  ))}
                </ul>
                <Link href={href} className={cn('mt-5', buttonVariants({ variant: plan.highlight ? 'primary' : 'outline', size: 'md' }))}>
                  {cta} <ArrowRight />
                </Link>
              </div>
            );
          })}
        </div>
        <p className="mt-4 text-[12px] leading-relaxed text-muted">
          说明：付费套餐通过创建订单 + 线下对公转账 + 平台管理员确认收款后开通，订单支付成功后可在线申请发票；如需在线支付通道（支付宝 / 微信 / Stripe），需由平台管理员在后台完成支付通道配置后启用。企业版支持定制配额与私有化部署，
          {salesEmail ? (
            <a href={`mailto:${salesEmail}`} className="text-blue-300 hover:text-cyan-300">
              联系 {salesEmail}
            </a>
          ) : (
            '可在注册后通过客服工单联系销售'
          )}
          。
        </p>
        <div className="mt-5 flex flex-wrap gap-4 text-[12.5px] text-muted">
          <Link href="/legal/refund" className="hover:text-ink">
            退款与订阅政策
          </Link>
          <Link href="/sla" className="hover:text-ink">
            SLA 与服务等级
          </Link>
          <Link href="/faq" className="hover:text-ink">
            常见问题
          </Link>
          <Link href="/legal/terms" className="hover:text-ink">
            服务条款
          </Link>
        </div>
        <ArticleMeta />
      </Section>
      <CtaBanner title="先用免费版跑通一次完整测试闭环" />
    </MarketingShell>
  );
}
