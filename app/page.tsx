import type { Metadata } from 'next';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  Bot,
  Bug,
  Gauge,
  GitBranch,
  Layers,
  ListChecks,
  Lock,
  MonitorSmartphone,
  Plug,
  Smartphone,
  Sparkles,
  Workflow,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { buttonVariants } from '@/components/ui/button';
import {
  ArticleMeta,
  BRAND_DEFINITION,
  CtaBanner,
  Eyebrow,
  FactBox,
  JsonLd,
  MarketingShell,
  Section,
} from '@/components/domain/marketing';

const TITLE = 'AI测试平台_APP网站小程序自动化测试与质量报告｜TestPilot AI';
const DESCRIPTION = '开源多端 AI 测试平台，覆盖 Web、APP、小程序、快应用与 API，支持 AI 用例生成、自动化执行、质量门禁、测试报告、缺陷闭环和多租户 RBAC。';
const APP_URL = process.env.APP_URL || 'http://localhost:3000';

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: '/' },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    type: 'website',
    url: '/',
    siteName: 'TestPilot AI',
    images: [{ url: '/og-cover.png', width: 1200, height: 630, alt: 'TestPilot AI 多端 AI 测试与质量闭环平台' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: DESCRIPTION,
    images: ['/og-cover.png'],
  },
};

const PLATFORM_CARDS = [
  { icon: MonitorSmartphone, name: 'Web 网站', desc: 'Playwright 可达性、标题、控制台错误与基础性能采集，失败时回退 HTTP 检查。', tag: '真实执行器' },
  { icon: Smartphone, name: '移动 APP', desc: '通过适配器管理应用、安装包元信息与设备能力，当前使用模拟执行器生成演示结果，可按需扩展真机适配器。', tag: '模拟执行' },
  { icon: Layers, name: '小程序', desc: '统一管理小程序资产与测试用例，真实运行环境由后续适配器接入。', tag: '模拟执行' },
  { icon: Workflow, name: '快应用', desc: '覆盖快应用资产、需求与用例编排，平台内结果明确标注模拟来源。', tag: '模拟执行' },
  { icon: Plug, name: 'API 接口', desc: '对选定请求做 HTTP 状态码、响应时间与 JSON 断言检查，支持 OpenAPI 导入。', tag: '真实执行器' },
];

const STEPS = [
  { step: '01', title: '接入资产与灵感', desc: '录入 URL、安装包元信息、OpenAPI 或需求文本，或一键载入内置示例项目。' },
  { step: '02', title: 'AI 生成结构化用例', desc: '规则生成器默认产出不少于 5 条草案，可勾选采纳、编辑步骤后入库。' },
  { step: '03', title: '编排并执行任务', desc: '选择测试类型、执行方式、环境与设备，查看排队、运行状态和分步日志。' },
  { step: '04', title: '报告与缺陷闭环', desc: '五类测试结果汇总为质量报告，失败用例一键创建缺陷并同步外部系统。' },
];

const FAQ_PREVIEW = [
  { q: '支持哪些应用？', a: 'Web、APP、小程序、快应用和 API；通过适配器统一管理，真实设备能力取决于执行资源。' },
  { q: 'AI 能否自动生成测试用例？', a: '可依据需求、URL 和 OpenAPI 生成结构化用例，支持人工审核、编辑与混合执行。' },
  { q: '是否支持 CI/CD？', a: '提供项目 Token、REST API、CLI/curl 示例和质量门禁结果。' },
];

export default function HomePage() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'TestPilot AI',
    applicationCategory: 'DeveloperApplication',
    operatingSystem: 'Web',
    description: DESCRIPTION,
    url: APP_URL,
    inLanguage: 'zh-CN',
    offers: {
      '@type': 'Offer',
      name: '免费套餐',
      price: '0',
      priceCurrency: 'CNY',
      description: '注册团队账号即可免费使用，包含 AI 用例生成、测试执行、报告导出与缺陷闭环；可按需升级付费套餐。',
    },
    featureList: [
      '五类测试：功能、性能稳定性、UI 兼容性、接口、安全隐私',
      'AI 用例生成：需求、URL 与 OpenAPI 输入',
      '混合执行：AI 自主、脚本与人工编排',
      '多租户团队 RBAC 权限隔离',
      '质量报告导出 HTML / JSON 与只读分享',
      '通知 Webhook 与缺陷同步',
    ],
  };

  return (
    <MarketingShell>
      <JsonLd data={jsonLd} />

      {/* 首屏 */}
      <div className="relative overflow-hidden border-b border-line">
        <div className="hero-grid pointer-events-none absolute inset-0" aria-hidden="true" />
        <div className="hero-glow pointer-events-none absolute inset-0" aria-hidden="true" />
        <div className="relative mx-auto grid max-w-console gap-8 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
          <div>
            <Eyebrow>多端 AI 质量平台 · 商业交付版</Eyebrow>
            <h1 className="text-[32px] font-semibold leading-[1.18] tracking-[-0.03em] text-ink sm:text-[42px] lg:text-[48px]">
              一个平台，完成多端 AI 测试与质量闭环
            </h1>
            <p className="mt-4 max-w-2xl text-[14px] leading-relaxed text-slate-300 sm:text-[15px]">
              统一管理 Web、APP、小程序、快应用与 API 测试资产：从需求或 OpenAPI 自动生成用例，经人工审核后创建测试任务，实时查看执行进度与日志，最终沉淀为可导出的质量报告，并把失败直接转为可追踪的缺陷。
            </p>
            <p className="mt-3 max-w-2xl text-[13px] leading-relaxed text-muted">{BRAND_DEFINITION}</p>
            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              <Link href="/register" className={cn(buttonVariants({ size: 'lg' }))}>
                免费注册试用 <ArrowRight />
              </Link>
              <Link href="/dashboard" className={cn(buttonVariants({ variant: 'secondary', size: 'lg' }))}>
                进入质量看板
              </Link>
              <Link href="/docs" className={cn(buttonVariants({ variant: 'ghost', size: 'lg' }))}>
                查看接入文档
              </Link>
            </div>
            <p className="mt-3 text-[11.5px] text-slate-500">
              无需绑定信用卡 · 支持自有团队注册与数据隔离 · 开源代码可独立部署
            </p>
          </div>

          <div className="relative" aria-hidden="true">
            <div className="rounded-card border border-line bg-card/90 p-4 shadow-panel backdrop-blur sm:p-5">
              <div className="flex items-center justify-between border-b border-line pb-3">
                <div className="flex items-center gap-2 text-[12.5px] font-medium text-ink">
                  <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-brand/20 text-brand-cyan">
                    <Gauge className="h-3.5 w-3.5" />
                  </span>
                  云享商城质量看板（示例）
                </div>
                <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-300">
                  门禁通过
                </span>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-control border border-line bg-sidebar/70 p-3">
                  <div className="text-[11.5px] text-muted">质量总分</div>
                  <div className="mt-1 text-[28px] font-semibold leading-none tabular-nums text-brand-cyan">92.4</div>
                  <div className="mt-1.5 text-[11px] text-emerald-300">较上次 +3.2</div>
                </div>
                <div className="rounded-control border border-line bg-sidebar/70 p-3">
                  <div className="text-[11.5px] text-muted">用例通过率</div>
                  <div className="mt-1 text-[28px] font-semibold leading-none tabular-nums text-ink">86.7%</div>
                  <div className="mt-1.5 text-[11px] text-muted">26 通过 / 4 失败</div>
                </div>
              </div>
              <div className="mt-3 rounded-control border border-line bg-sidebar/70 p-3">
                <div className="flex items-center justify-between text-[11.5px] text-muted">
                  <span>五类测试分类得分</span>
                  <span className="text-slate-400">来自任务结果</span>
                </div>
                <div className="mt-2.5 space-y-2">
                  {[
                    { label: '功能', score: 94, width: '94%', tone: 'bg-brand' },
                    { label: '性能稳定性', score: 88, width: '88%', tone: 'bg-brand-cyan' },
                    { label: 'UI 兼容性', score: 91, width: '91%', tone: 'bg-emerald-400' },
                    { label: '接口', score: 96, width: '96%', tone: 'bg-brand' },
                    { label: '安全隐私', score: 82, width: '82%', tone: 'bg-amber-400' },
                  ].map((item) => (
                    <div key={item.label} className="flex items-center gap-2 text-[11.5px]">
                      <span className="w-16 shrink-0 text-slate-400">{item.label}</span>
                      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-hover">
                        <span className={cn('block h-full rounded-full', item.tone)} style={{ width: item.width }} />
                      </span>
                      <span className="w-8 shrink-0 text-right tabular-nums text-slate-300">{item.score}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
                <span className="rounded-full border border-line bg-hover/70 px-2 py-0.5 text-slate-300">Web · 真实检查</span>
                <span className="rounded-full border border-line bg-hover/70 px-2 py-0.5 text-slate-300">API · 真实 HTTP</span>
                <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-amber-200">APP / 小程序 · 模拟执行</span>
              </div>
            </div>
            <div className="absolute -bottom-4 -left-4 hidden rounded-card border border-line bg-sidebar px-3 py-2.5 text-[11.5px] shadow-panel sm:block">
              <div className="flex items-center gap-1.5 text-violet-200">
                <Sparkles className="h-3.5 w-3.5" /> AI 生成 8 条用例草案
              </div>
              <div className="mt-0.5 text-muted">人工审核 · 勾选采纳 · 再入库</div>
            </div>
          </div>
        </div>
      </div>

      {/* H2 1: 多端覆盖 */}
      <Section id="multi-platform">
        <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-start">
          <div>
            <Eyebrow>多端覆盖</Eyebrow>
            <h2 className="text-[24px] font-semibold leading-tight tracking-[-0.02em] text-ink sm:text-[28px]">
              多端覆盖：Web、APP、小程序、快应用与 API 统一管理
            </h2>
            <p className="mt-3 text-[13.5px] leading-relaxed text-muted">
              用同一套项目、应用、用例与报告模型管理五端测试资产。Web 与 API 具备可直接运行的真实检查器；APP、小程序与快应用通过适配器管理，模拟执行结果明确标注来源，不伪装真实设备数据。
            </p>
            <div className="mt-4 flex flex-wrap gap-2.5">
              <Link href="/features/multi-platform-testing" className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }))}>
                了解多端测试 <ArrowRight />
              </Link>
              <Link href="/features/ai-case-generation" className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }))}>
                AI 用例生成
              </Link>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {PLATFORM_CARDS.map((item) => (
              <div key={item.name} className="rounded-card border border-line bg-card p-4 transition-colors duration-200 hover:border-brand/40 hover:bg-hover/60">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-[13.5px] font-semibold text-ink">
                    <item.icon className="h-4 w-4 text-brand-cyan" /> {item.name}
                  </span>
                  <span
                    className={cn(
                      'rounded-full border px-2 py-0.5 text-[10.5px]',
                      item.tag === '真实执行器'
                        ? 'border-cyan-500/30 bg-cyan-500/10 text-cyan-200'
                        : 'border-amber-500/30 bg-amber-500/10 text-amber-200',
                    )}
                  >
                    {item.tag}
                  </span>
                </div>
                <p className="mt-2 text-[12.5px] leading-relaxed text-muted">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </Section>

      {/* H2 2: AI 用例生成 */}
      <Section id="ai-case-generation" className="border-y border-line bg-sidebar/30">
        <div className="grid gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
          <div>
            <Eyebrow>AI 用例生成</Eyebrow>
            <h2 className="text-[24px] font-semibold leading-tight tracking-[-0.02em] text-ink sm:text-[28px]">
              AI 用例生成：从需求、URL 与 OpenAPI 到结构化用例
            </h2>
            <p className="mt-3 text-[13.5px] leading-relaxed text-muted">
              输入需求片段、页面 URL 或 OpenAPI 文档，平台生成包含模块、优先级、类型、动作、目标、输入与预期结果的用例草案。默认规则生成器无需任何密钥即可产出不少于 5 条草案；配置 OPENAI_API_KEY 后调用兼容接口，失败时自动回退本地生成器并标明来源。
            </p>
            <div className="mt-4 flex flex-wrap gap-2.5">
              <Link href="/features/ai-case-generation" className={cn(buttonVariants({ variant: 'ai', size: 'sm' }))}>
                <Sparkles /> 了解 AI 用例生成 <ArrowRight />
              </Link>
              <Link href="/docs" className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }))}>
                查看配置文档
              </Link>
            </div>
          </div>
          <div className="rounded-card border border-line bg-card p-4">
            <div className="flex items-center justify-between border-b border-line pb-3 text-[12.5px]">
              <span className="flex items-center gap-1.5 font-medium text-violet-200">
                <Bot className="h-4 w-4" /> AI 用例草案预览
              </span>
              <span className="text-[11px] text-muted">来源：规则生成器 / LLM 适配器</span>
            </div>
            <ul className="mt-3 space-y-2.5">
              {[
                { title: '登录后进入个人中心，校验用户信息展示', module: '账号与登录', priority: 'P0', type: '功能' },
                { title: '购物车结算接口返回 200 且订单号非空', module: '接口契约', priority: 'P1', type: '接口' },
                { title: '首屏加载时间在 2 秒内且无控制台错误', module: '性能基线', priority: 'P1', type: '性能稳定性' },
                { title: '移动端 375px 视口下无横向溢出', module: '兼容性', priority: 'P2', type: 'UI 兼容性' },
                { title: '未登录访问订单列表被拒绝且不泄露数据', module: '安全与隐私', priority: 'P0', type: '安全隐私' },
              ].map((row) => (
                <li key={row.title} className="flex items-start gap-2.5 rounded-control border border-line bg-sidebar/60 px-3 py-2">
                  <input type="checkbox" defaultChecked readOnly className="mt-0.5 h-3.5 w-3.5 accent-[#8B5CF6]" aria-label={`采纳：${row.title}`} />
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-medium text-ink">{row.title}</div>
                    <div className="mt-1 flex flex-wrap gap-1.5 text-[10.5px] text-muted">
                      <span className="rounded-full border border-line px-1.5 py-0.5">{row.module}</span>
                      <span className="rounded-full border border-line px-1.5 py-0.5">{row.priority}</span>
                      <span className="rounded-full border border-line px-1.5 py-0.5">{row.type}</span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[11.5px] text-muted">草案需人工审核、编辑后入库，不会未经确认自动写入测试资产。</p>
          </div>
        </div>
      </Section>

      {/* H2 3: 混合执行 */}
      <Section id="hybrid-execution">
        <div className="max-w-3xl">
          <Eyebrow>混合执行</Eyebrow>
          <h2 className="text-[24px] font-semibold leading-tight tracking-[-0.02em] text-ink sm:text-[28px]">
            混合执行：AI 自主、脚本与人工编排统一调度
          </h2>
          <p className="mt-3 text-[13.5px] leading-relaxed text-muted">
            创建任务时选择 AI 自主、脚本或混合执行方式，支持立即执行、定时配置草稿与任务取消；执行过程展示排队、运行、完成、失败状态与分步骤日志。生产环境通过 Redis + BullMQ 独立 Worker 调度任务，未配置 Redis 时自动回退进程内队列。
          </p>
        </div>
        <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {STEPS.map((item) => (
            <div key={item.step} className="rounded-card border border-line bg-card p-4">
              <div className="text-[11px] font-semibold tracking-[0.08em] text-brand-cyan">{item.step}</div>
              <div className="mt-1.5 text-[14px] font-semibold text-ink">{item.title}</div>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">{item.desc}</p>
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-2.5">
          <Link href="/solutions/ci-cd-testing" className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }))}>
            查看 CI/CD 方案 <ArrowRight />
          </Link>
          <Link href="/pricing" className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }))}>
            套餐与定价
          </Link>
        </div>
      </Section>

      {/* H2 4: 质量看板 */}
      <Section id="quality-dashboard" className="border-y border-line bg-sidebar/30">
        <div className="grid gap-8 lg:grid-cols-[0.95fr_1.05fr] lg:items-center">
          <div className="order-2 lg:order-1">
            <div className="rounded-card border border-line bg-card p-4">
              <div className="flex items-center justify-between text-[12.5px]">
                <span className="flex items-center gap-1.5 font-medium text-ink">
                  <Activity className="h-4 w-4 text-brand-cyan" /> 近 5 次任务质量趋势（示例）
                </span>
                <span className="text-[11px] text-muted">分数范围 0–100</span>
              </div>
              <div className="mt-4 flex h-36 items-end gap-3">
                {[
                  { label: 'T-4', score: 74 },
                  { label: 'T-3', score: 81 },
                  { label: 'T-2', score: 86 },
                  { label: 'T-1', score: 89 },
                  { label: '当前', score: 92 },
                ].map((item) => (
                  <div key={item.label} className="flex flex-1 flex-col items-center gap-1.5">
                    <span className="text-[11px] tabular-nums text-slate-300">{item.score}</span>
                    <div className="flex h-24 w-full items-end rounded-md bg-hover/60">
                      <div className="w-full rounded-md bg-gradient-to-t from-brand to-brand-cyan" style={{ height: `${item.score}%` }} />
                    </div>
                    <span className="text-[11px] text-muted">{item.label}</span>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-[11.5px] text-muted">文本摘要：示例质量分从 74 持续提升至 92，当前门禁阈值 80，整体呈上升趋势。</p>
            </div>
          </div>
          <div className="order-1 lg:order-2">
            <Eyebrow>质量看板</Eyebrow>
            <h2 className="text-[24px] font-semibold leading-tight tracking-[-0.02em] text-ink sm:text-[28px]">
              质量看板：五类测试结果与质量评分一屏掌握
            </h2>
            <p className="mt-3 text-[13.5px] leading-relaxed text-muted">
              看板汇总质量总分、通过率、执行次数与未关闭缺陷；报告包含功能、性能稳定性、UI 兼容性、接口、安全隐私五类结果，以及 P95 响应、崩溃/ANR、趋势、平台分布、失败聚类与失败详情。数据全部来自任务结果，支持 HTML / JSON 导出与只读分享。
            </p>
            <div className="mt-4 flex flex-wrap gap-2.5">
              <Link href="/features/multi-platform-testing" className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }))}>
                查看多端报告能力 <ArrowRight />
              </Link>
              <Link href="/blog/quality-report-template-guide" className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }))}>
                阅读：测试报告模板指南
              </Link>
            </div>
          </div>
        </div>
      </Section>

      {/* H2 5: 缺陷与 CI/CD */}
      <Section id="defects-ci">
        <div className="max-w-3xl">
          <Eyebrow>缺陷与 CI/CD</Eyebrow>
          <h2 className="text-[24px] font-semibold leading-tight tracking-[-0.02em] text-ink sm:text-[28px]">
            缺陷与 CI/CD：从失败复现到质量门禁的完整闭环
          </h2>
          <p className="mt-3 text-[13.5px] leading-relaxed text-muted">
            失败用例可一键创建缺陷，自动带入复现步骤、环境、期望/实际结果与附件链接；平台内支持状态流转、指派与评论，并可同步到 Jira、Linear 或通用 Webhook。CI 流水线只需项目 Token 即可触发任务、查询结果，并以退出码执行质量门禁。
          </p>
        </div>
        <div className="mt-6 grid gap-3 md:grid-cols-3">
          <div className="rounded-card border border-line bg-card p-4">
            <div className="flex items-center gap-2 text-[13.5px] font-semibold text-ink">
              <Bug className="h-4 w-4 text-red-400" /> 缺陷闭环
            </div>
            <p className="mt-2 text-[12.5px] leading-relaxed text-muted">创建、指派、评论、状态流转与外部同步失败兜底，平台内缺陷始终先保存成功。</p>
            <Link href="/docs" className="mt-3 inline-flex items-center gap-1 text-[12.5px] text-blue-300 hover:text-cyan-300">
              缺陷字段说明 <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="rounded-card border border-line bg-card p-4">
            <div className="flex items-center gap-2 text-[13.5px] font-semibold text-ink">
              <GitBranch className="h-4 w-4 text-brand-cyan" /> CI/CD 门禁
            </div>
            <p className="mt-2 text-[12.5px] leading-relaxed text-muted">项目 Token 认证，REST API 创建并轮询任务，退出码 0/1/2/3 明确区分通过与阻断。</p>
            <Link href="/solutions/ci-cd-testing" className="mt-3 inline-flex items-center gap-1 text-[12.5px] text-blue-300 hover:text-cyan-300">
              CI/CD 测试方案 <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="rounded-card border border-line bg-card p-4">
            <div className="flex items-center gap-2 text-[13.5px] font-semibold text-ink">
              <Lock className="h-4 w-4 text-emerald-400" /> 多租户与安全
            </div>
            <p className="mt-2 text-[12.5px] leading-relaxed text-muted">团队级数据隔离、服务端角色校验、密码哈希、HttpOnly 会话、CSRF 与限流，默认阻止内网与元数据扫描。</p>
            <Link href="/docs" className="mt-3 inline-flex items-center gap-1 text-[12.5px] text-blue-300 hover:text-cyan-300">
              安全与执行器限制 <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2.5">
          <Link href="/pricing" className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }))}>
            查看定价 <ArrowRight />
          </Link>
          <Link href="/features/ai-case-generation" className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }))}>
            AI 用例生成
          </Link>
          <Link href="/blog/api-testing-checklist" className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }))}>
            接口测试清单
          </Link>
        </div>
      </Section>

      {/* 事实与 FAQ 预览 */}
      <Section className="border-t border-line pt-10">
        <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
          <FactBox />
          <div className="rounded-card border border-line bg-card p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-ink">
                <ListChecks className="h-4 w-4 text-brand-cyan" /> 常见问题
              </div>
              <Link href="/faq" className="text-[12px] text-blue-300 hover:text-cyan-300">
                全部 5 个问答 <ArrowRight className="inline h-3 w-3" />
              </Link>
            </div>
            <dl className="mt-3 space-y-3">
              {FAQ_PREVIEW.map((item) => (
                <div key={item.q}>
                  <dt className="text-[12.5px] font-medium text-ink">{item.q}</dt>
                  <dd className="mt-0.5 text-[12px] leading-relaxed text-muted">{item.a}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
        <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-[12.5px] text-muted">
          <Link href="/features/ai-case-generation" className="hover:text-ink">
            功能：AI 用例生成
          </Link>
          <Link href="/features/multi-platform-testing" className="hover:text-ink">
            功能：多端测试执行
          </Link>
          <Link href="/solutions/ci-cd-testing" className="hover:text-ink">
            方案：CI/CD 测试
          </Link>
          <Link href="/pricing" className="hover:text-ink">
            定价
          </Link>
          <Link href="/docs" className="hover:text-ink">
            文档
          </Link>
          <Link href="/blog" className="hover:text-ink">
            博客
          </Link>
        </div>
        <ArticleMeta />
      </Section>

      <CtaBanner />
    </MarketingShell>
  );
}
