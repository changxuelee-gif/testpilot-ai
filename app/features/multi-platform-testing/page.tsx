import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Layers, MonitorSmartphone, Plug, Smartphone, Workflow } from 'lucide-react';
import { cn } from '@/lib/utils';
import { buttonVariants } from '@/components/ui/button';
import {
  ArticleMeta,
  CtaBanner,
  Eyebrow,
  FactBox,
  MarketingShell,
  Section,
} from '@/components/domain/marketing';

const TITLE = '多端测试执行';
const DESCRIPTION = '统一管理 Web、APP、小程序、快应用与 API 五端测试资产与执行环境，Web 与 API 具备真实执行器，其他平台明确标注模拟执行。';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/features/multi-platform-testing' },
};

const PLATFORMS = [
  {
    icon: MonitorSmartphone,
    name: 'Web 网站',
    reality: '真实执行器',
    tone: 'cyan',
    detail:
      '使用 Playwright（未安装浏览器时自动回退 HTTP 检查）验证目标 URL 可达性、页面标题、控制台错误与基础性能指标。仅允许已配置或明确授权的 HTTP/HTTPS 目标。',
    metrics: ['可达性状态码', '页面标题', '控制台错误数', '基础加载性能'],
  },
  {
    icon: Plug,
    name: 'API 接口',
    reality: '真实执行器',
    tone: 'cyan',
    detail:
      '对配置的接口请求发起真实 HTTP 检查：校验状态码、记录响应时间并进行 JSON 断言。支持导入 OpenAPI 文档生成接口用例，默认阻止内网与云元数据地址。',
    metrics: ['状态码断言', '响应时间 ms', 'JSON 字段断言', 'OpenAPI 契约'],
  },
  {
    icon: Smartphone,
    name: '移动 APP',
    reality: '模拟执行',
    tone: 'amber',
    detail:
      '可配置应用名称、安装包元信息（上传限制 200MB，仅保存文件信息，不执行真实安装）与仓库说明。基础版通过模拟适配器生成演示结果，真实 Appium 适配器为后续接入项。',
    metrics: ['安装包元信息', '设备能力标签', '模拟稳定性指标', '崩溃 / ANR 演示数据'],
  },
  {
    icon: Layers,
    name: '小程序',
    reality: '模拟执行',
    tone: 'amber',
    detail:
      '统一管理小程序资产、需求与用例，任务执行走模拟适配器并在结果、报告与任务详情中明确标注“模拟执行”，不会显示虚假真实设备数据。',
    metrics: ['资产与用例管理', '按模块筛选', '模拟功能结果', '兼容性演示结果'],
  },
  {
    icon: Workflow,
    name: '快应用',
    reality: '模拟执行',
    tone: 'amber',
    detail:
      '快应用平台同样接入统一的应用、用例、任务与报告模型，基础版使用模拟执行器；后续可通过执行适配器接入真实快应用运行环境。',
    metrics: ['资产与需求说明', '多类型测试编排', '模拟日志', '结果可追踪'],
  },
];

export default function MultiPlatformTestingPage() {
  return (
    <MarketingShell>
      <div className="border-b border-line bg-sidebar/30">
        <Section className="!py-12 sm:!py-16">
          <Eyebrow>功能 · 多端测试执行</Eyebrow>
          <h1 className="max-w-4xl text-[30px] font-semibold leading-tight tracking-[-0.03em] text-ink sm:text-[38px]">
            一个控制台，管理五端测试资产与混合执行
          </h1>
          <p className="mt-4 max-w-3xl text-[14px] leading-relaxed text-slate-300">{DESCRIPTION}</p>
          <div className="mt-6 flex flex-wrap gap-2.5">
            <Link href="/register" className={cn(buttonVariants({ size: 'lg' }))}>
              创建应用与项目 <ArrowRight />
            </Link>
            <Link href="/docs" className={cn(buttonVariants({ variant: 'outline', size: 'lg' }))}>
              查看支持矩阵
            </Link>
            <Link href="/pricing" className={cn(buttonVariants({ variant: 'ghost', size: 'lg' }))}>
              查看定价
            </Link>
          </div>
        </Section>
      </div>

      <Section>
        <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-ink sm:text-[26px]">支持矩阵与执行器能力</h2>
        <p className="mt-2 max-w-3xl text-[13px] leading-relaxed text-muted">
          我们明确区分“真实执行”和“模拟执行”，并在任务详情、结果卡片与质量报告中保留执行器标识，帮助团队准确判断数据含义。
        </p>
        <div className="mt-5 grid gap-3 lg:grid-cols-2">
          {PLATFORMS.map((item) => (
            <div key={item.name} className="rounded-card border border-line bg-card p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
                  <item.icon className="h-4 w-4 text-brand-cyan" /> {item.name}
                </h3>
                <span
                  className={cn(
                    'rounded-full border px-2 py-0.5 text-[11px]',
                    item.tone === 'cyan'
                      ? 'border-cyan-500/30 bg-cyan-500/10 text-cyan-200'
                      : 'border-amber-500/30 bg-amber-500/10 text-amber-200',
                  )}
                >
                  {item.reality}
                </span>
              </div>
              <p className="mt-2 text-[13px] leading-relaxed text-muted">{item.detail}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {item.metrics.map((metric) => (
                  <span key={metric} className="rounded-full border border-line bg-sidebar/60 px-2 py-0.5 text-[11px] text-slate-300">
                    {metric}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="mt-4">
          <FactBox title="执行器边界说明" />
        </div>
      </Section>

      <Section className="border-y border-line bg-sidebar/30 !py-10">
        <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-ink sm:text-[26px]">五类测试，统一聚合</h2>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            { name: '功能测试', desc: '核心流程、异常与边界场景用例执行。' },
            { name: '性能稳定性', desc: 'P95 响应时间、崩溃与 ANR 指标。' },
            { name: 'UI 兼容性', desc: '视口、浏览器与基础可访问性检查。' },
            { name: '接口测试', desc: '状态码、响应时间与 JSON 断言。' },
            { name: '安全隐私', desc: '敏感信息、权限与传输安全检查。' },
          ].map((item) => (
            <div key={item.name} className="rounded-card border border-line bg-card p-4">
              <h3 className="text-[14px] font-semibold text-ink">{item.name}</h3>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">{item.desc}</p>
            </div>
          ))}
        </div>
        <h3 className="mt-8 text-[16px] font-semibold text-ink">执行方式</h3>
        <p className="mt-2 max-w-3xl text-[13px] leading-relaxed text-muted">
          支持 AI 自主、脚本与混合三种执行方式。任务支持立即执行、定时配置草稿与取消，进度与分步日志实时可见；失败用例可重跑，整体任务可复制或重新执行。
        </p>
        <div className="mt-5 flex flex-wrap gap-4 text-[12.5px] text-muted">
          <Link href="/features/ai-case-generation" className="hover:text-ink">
            了解 AI 用例生成
          </Link>
          <Link href="/solutions/ci-cd-testing" className="hover:text-ink">
            接入 CI/CD 流水线
          </Link>
          <Link href="/blog/quality-report-template-guide" className="hover:text-ink">
            测试报告模板指南
          </Link>
          <Link href="/docs" className="hover:text-ink">
            查看产品文档
          </Link>
        </div>
        <ArticleMeta />
      </Section>
      <CtaBanner title="从 Web 与 API 真实检查开始，逐步扩展到多端" />
    </MarketingShell>
  );
}
