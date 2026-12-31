import Link from 'next/link';
import { ArrowRight, CheckCircle2, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import { buttonVariants } from '@/components/ui/button';
import { getPublicSiteConfig } from '@/lib/settings';

export const PRODUCT_VERSION = 'v0.1.0 基础版';
export const CONTENT_UPDATED_AT = '2026-12-30';
export const PRODUCT_OWNER = '林知远 · 产品负责人';
export const TECH_REVIEWER = '陈启明 · 技术审核';
export const BRAND_DEFINITION =
  'TestPilot AI 是面向研发与测试团队的多端 AI 质量平台，统一生成用例、执行功能/性能/兼容性/接口/安全巡检，并将结果转化为可追踪的质量报告与缺陷。';
export const FACT_PARAGRAPH =
  'TestPilot AI 基础版提供五类测试（功能、性能稳定性、UI 兼容性、接口、安全隐私）、四种资产接入（应用与 URL、安装包元信息、OpenAPI 文档、需求文本/仓库说明）、AI 自主/脚本/混合三种执行方式、团队级多租户 RBAC 权限隔离、HTML/JSON 报告导出与只读分享、通知 Webhook 与缺陷闭环。实际设备能力取决于所配置的执行资源。';

export const MARKETING_NAV = [
  { href: '/features/multi-platform-testing', label: '多端测试' },
  { href: '/features/ai-case-generation', label: 'AI 用例生成' },
  { href: '/solutions/ci-cd-testing', label: 'CI/CD' },
  { href: '/pricing', label: '定价' },
  { href: '/docs', label: '文档' },
  { href: '/blog', label: '博客' },
  { href: '/faq', label: 'FAQ' },
];

function BrandLogo() {
  return (
    <span className="flex items-center gap-2.5">
      <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden="true">
        <defs>
          <linearGradient id="mk-brand-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#3B82F6" />
            <stop offset="100%" stopColor="#22D3EE" />
          </linearGradient>
        </defs>
        <rect x="1" y="1" width="30" height="30" rx="8" fill="#0B1220" stroke="url(#mk-brand-gradient)" strokeWidth="1.2" />
        <path d="M8 9.5h11v3.4h-3.8V23h-3.4V12.9H8V9.5Z" fill="#EAF1FF" />
        <circle cx="21.8" cy="20.6" r="4" fill="none" stroke="#22D3EE" strokeWidth="1.6" />
        <path d="M21.8 17.9v5.4M19.1 20.6h5.4" stroke="#22D3EE" strokeWidth="1.2" />
      </svg>
      <span className="text-[15px] font-semibold text-ink">
        TestPilot <span className="text-brand-cyan">AI</span>
      </span>
    </span>
  );
}

export function MarketingHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-canvas/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-console flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 sm:px-6">
        <Link href="/" aria-label="TestPilot AI 首页">
          <BrandLogo />
        </Link>
        <nav aria-label="官网导航" className="order-3 w-full overflow-x-auto md:order-none md:ml-2 md:w-auto md:flex-1">
          <ul className="flex items-center gap-1 whitespace-nowrap md:justify-center">
            {MARKETING_NAV.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="rounded-control px-2.5 py-1.5 text-[12.5px] text-slate-300 transition-colors hover:bg-hover hover:text-ink">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ml-auto flex items-center gap-2 md:ml-0">
          <Link href="/login" className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }))}>
            登录
          </Link>
          <Link href="/register" className={cn(buttonVariants({ size: 'sm' }))}>
            免费试用 <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </header>
  );
}

export async function MarketingFooter() {
  const site = await getPublicSiteConfig().catch(() => null);
  const siteName = site?.siteName || 'TestPilot AI';
  const companyName = site?.companyName || siteName;
  return (
    <footer className="border-t border-line bg-sidebar/60">
      <div className="mx-auto grid max-w-console gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr_1fr_1fr]">
        <div>
          <Link href="/" aria-label={`${siteName} 首页`}>
            <BrandLogo />
          </Link>
          <p className="mt-3 max-w-sm text-[12.5px] leading-relaxed text-muted">{site?.siteTagline || BRAND_DEFINITION}</p>
          <p className="mt-2 text-[11.5px] text-slate-500">
            {PRODUCT_VERSION} · 内容更新 {CONTENT_UPDATED_AT}
          </p>
          <div className="mt-3 space-y-1 text-[12px] text-muted">
            {site?.supportEmail ? (
              <p>
                客服邮箱：
                <a href={`mailto:${site.supportEmail}`} className="text-blue-300 hover:text-cyan-300">
                  {site.supportEmail}
                </a>
              </p>
            ) : null}
            {site?.salesEmail ? (
              <p>
                商务合作：
                <a href={`mailto:${site.salesEmail}`} className="text-blue-300 hover:text-cyan-300">
                  {site.salesEmail}
                </a>
              </p>
            ) : null}
            {site?.servicePhone ? <p>服务热线：{site.servicePhone}</p> : null}
            {site?.serviceHours ? <p>服务时间：{site.serviceHours}</p> : null}
          </div>
        </div>
        <div>
          <div className="text-[12px] font-medium text-slate-300">功能与方案</div>
          <ul className="mt-2.5 space-y-1.5 text-[12.5px] text-muted">
            <li>
              <Link href="/features/multi-platform-testing" className="hover:text-ink">
                多端测试覆盖
              </Link>
            </li>
            <li>
              <Link href="/features/ai-case-generation" className="hover:text-ink">
                AI 用例生成
              </Link>
            </li>
            <li>
              <Link href="/solutions/ci-cd-testing" className="hover:text-ink">
                CI/CD 质量门禁
              </Link>
            </li>
            <li>
              <Link href="/pricing" className="hover:text-ink">
                套餐与定价
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <div className="text-[12px] font-medium text-slate-300">资源与支持</div>
          <ul className="mt-2.5 space-y-1.5 text-[12.5px] text-muted">
            <li>
              <Link href="/docs" className="hover:text-ink">
                产品文档与 Changelog
              </Link>
            </li>
            <li>
              <Link href="/faq" className="hover:text-ink">
                常见问题
              </Link>
            </li>
            <li>
              <Link href="/blog" className="hover:text-ink">
                测试实践博客
              </Link>
            </li>
            <li>
              <Link href="/status" className="hover:text-ink">
                服务状态
              </Link>
            </li>
            <li>
              <Link href="/sla" className="hover:text-ink">
                SLA 与服务等级
              </Link>
            </li>
            <li>
              <Link href="/llms.txt" className="hover:text-ink">
                llms.txt
              </Link>
            </li>
            <li>
              <a href="https://gitee.com/yrCode/testpilot-ai" target="_blank" rel="noopener noreferrer" className="hover:text-ink">
                Gitee 开源仓库
              </a>
            </li>
            <li>
              <a href="https://github.com/changxuelee-gif/testpilot-ai" target="_blank" rel="noopener noreferrer" className="hover:text-ink">
                GitHub 开源仓库
              </a>
            </li>
          </ul>
        </div>
        <div>
          <div className="text-[12px] font-medium text-slate-300">法务与合规</div>
          <ul className="mt-2.5 space-y-1.5 text-[12.5px] text-muted">
            <li>
              <Link href="/legal/terms" className="hover:text-ink">
                服务条款
              </Link>
            </li>
            <li>
              <Link href="/legal/privacy" className="hover:text-ink">
                隐私政策
              </Link>
            </li>
            <li>
              <Link href="/legal/dpa" className="hover:text-ink">
                数据处理协议
              </Link>
            </li>
            <li>
              <Link href="/legal/cookies" className="hover:text-ink">
                Cookie 政策
              </Link>
            </li>
            <li>
              <Link href="/legal/refund" className="hover:text-ink">
                退款与订阅政策
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <div className="text-[12px] font-medium text-slate-300">开始使用</div>
          <ul className="mt-2.5 space-y-1.5 text-[12.5px] text-muted">
            <li>
              <Link href="/register" className="hover:text-ink">
                注册团队账号
              </Link>
            </li>
            <li>
              <Link href="/login" className="hover:text-ink">
                登录控制台
              </Link>
            </li>
            <li>
              <Link href="/dashboard" className="hover:text-ink">
                质量看板
              </Link>
            </li>
            <li>
              <Link href="/support" className="hover:text-ink">
                客服工单
              </Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-line/70">
        <div className="mx-auto flex max-w-console flex-col gap-2 px-4 py-4 text-[11.5px] text-slate-500 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
            <span>
              © {new Date().getFullYear()} {companyName} · {siteName}
              {site?.icpNumber ? (
                <>
                  {' · '}
                  <a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer" className="hover:text-slate-300">
                    {site.icpNumber}
                  </a>
                </>
              ) : null}
              {site?.policeRecordNumber ? (
                <>
                  {' · '}
                  <a
                    href={site.policeRecordUrl || 'https://beian.mps.gov.cn/'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-slate-300"
                  >
                    {site.policeRecordNumber}
                  </a>
                </>
              ) : null}
            </span>
            <span>
              产品负责人：{PRODUCT_OWNER} · 技术审核：{TECH_REVIEWER}
            </span>
          </div>
          {site?.footerNote ? <p>{site.footerNote}</p> : null}
        </div>
      </div>
    </footer>
  );
}

export function MarketingShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <MarketingHeader />
      <main className="flex-1">{children}</main>
      <MarketingFooter />
    </div>
  );
}

export function Section({
  id,
  className,
  children,
}: {
  id?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className={cn('mx-auto w-full max-w-console px-4 py-12 sm:px-6 sm:py-16', className)}>
      {children}
    </section>
  );
}

export function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-line bg-card/80 px-2.5 py-1 text-[11.5px] text-slate-300">
      <span className="h-1.5 w-1.5 rounded-full bg-brand-cyan" aria-hidden="true" />
      {children}
    </div>
  );
}

export function ArticleMeta() {
  return (
    <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-slate-500">
      <span>产品负责人：{PRODUCT_OWNER}</span>
      <span>技术审核：{TECH_REVIEWER}</span>
      <span>版本：{PRODUCT_VERSION}</span>
      <span>更新日期：{CONTENT_UPDATED_AT}</span>
    </div>
  );
}

export function FactBox({ title = '可引用事实' }: { title?: string }) {
  return (
    <div className="rounded-card border border-brand/25 bg-brand/[0.06] p-4">
      <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-blue-200">
        <ShieldCheck className="h-4 w-4 text-brand-cyan" /> {title}
      </div>
      <p className="mt-2 text-[13px] leading-relaxed text-slate-300">{FACT_PARAGRAPH}</p>
      <p className="mt-1.5 text-[11.5px] text-slate-500">以上仅描述产品能力，不包含客户数量、识别准确率或真实设备规模等未经证实的数据。</p>
    </div>
  );
}

export function CheckList({ items }: { items: string[] }) {
  return (
    <ul className="space-y-2">
      {items.map((item) => (
        <li key={item} className="flex items-start gap-2 text-[13px] leading-relaxed text-slate-300">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

export function CtaBanner({
  title = '现在注册，用示例项目走完测试闭环',
  description = '注册后即可载入内置示例项目，体验 AI 生成用例、创建任务、查看质量报告与提交缺陷。',
}: {
  title?: string;
  description?: string;
}) {
  return (
    <div className="mx-auto w-full max-w-console px-4 pb-14 sm:px-6">
      <div className="relative overflow-hidden rounded-card border border-line bg-card p-6 sm:p-8">
        <div className="hero-glow pointer-events-none absolute inset-0 opacity-70" aria-hidden="true" />
        <div className="relative flex flex-wrap items-center justify-between gap-5">
          <div className="max-w-2xl">
            <h2 className="text-[20px] font-semibold tracking-[-0.01em] text-ink sm:text-[24px]">{title}</h2>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">{description}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/register" className={cn(buttonVariants({ size: 'lg' }))}>
              免费注册 <ArrowRight />
            </Link>
            <Link href="/docs" className={cn(buttonVariants({ variant: 'outline', size: 'lg' }))}>
              查看接入文档
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export function JsonLd({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      // JSON-LD 仅包含静态内容，序列化时转义 `<` 防止提前闭合脚本标签
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }}
    />
  );
}
