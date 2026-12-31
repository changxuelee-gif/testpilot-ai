import type { Metadata } from 'next';
import Link from 'next/link';
import { ArticleMeta, CtaBanner, Eyebrow, FactBox, JsonLd, MarketingShell, Section } from '@/components/domain/marketing';

const TITLE = '常见问题 FAQ';
const DESCRIPTION = 'TestPilot AI 常见问题：支持的应用类型、AI 用例生成、CI/CD 接入、报告内容与缺陷同步。';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/faq' },
};

const FAQ_ITEMS = [
  {
    q: '支持哪些应用？',
    a: 'Web、APP、小程序、快应用和 API；基础版通过适配器管理，真实设备能力取决于执行资源。',
  },
  {
    q: 'AI 能否自动生成测试用例？',
    a: '可依据需求、URL 和 OpenAPI 生成结构化用例，支持人工审核、编辑与混合执行。',
  },
  {
    q: '是否支持 CI/CD？',
    a: '提供项目 Token、REST API、CLI/curl 示例和质量门禁结果。',
  },
  {
    q: '报告包含什么？',
    a: '质量评分、通过率、性能指标、UI 兼容性、接口断言、安全隐私风险、日志和失败复现信息。',
  },
  {
    q: '能否同步缺陷？',
    a: '可在平台内流转，并通过 Webhook/外部缺陷工具同步状态与链接。',
  },
];

export default function FaqPage() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ_ITEMS.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.a,
      },
    })),
  };

  return (
    <MarketingShell>
      <JsonLd data={jsonLd} />
      <div className="border-b border-line bg-sidebar/30">
        <Section className="!py-12 sm:!py-16">
          <Eyebrow>FAQ</Eyebrow>
          <h1 className="max-w-4xl text-[30px] font-semibold leading-tight tracking-[-0.03em] text-ink sm:text-[38px]">
            关于多端 AI 测试与质量闭环的常见问题
          </h1>
          <p className="mt-4 max-w-3xl text-[14px] leading-relaxed text-slate-300">{DESCRIPTION}</p>
        </Section>
      </div>

      <Section>
        <div className="space-y-3">
          {FAQ_ITEMS.map((item, index) => (
            <article key={item.q} className="rounded-card border border-line bg-card p-5">
              <h2 className="flex items-start gap-2.5 text-[16px] font-semibold text-ink">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-brand/15 font-mono text-[11.5px] text-brand-cyan">
                  Q{index + 1}
                </span>
                {item.q}
              </h2>
              <p className="mt-2 pl-[34px] text-[13.5px] leading-relaxed text-slate-300">{item.a}</p>
            </article>
          ))}
        </div>
        <div className="mt-5">
          <FactBox />
        </div>
        <div className="mt-5 flex flex-wrap gap-4 text-[12.5px] text-muted">
          <Link href="/features/multi-platform-testing" className="hover:text-ink">
            多端测试执行能力
          </Link>
          <Link href="/features/ai-case-generation" className="hover:text-ink">
            AI 用例生成
          </Link>
          <Link href="/solutions/ci-cd-testing" className="hover:text-ink">
            CI/CD 测试方案
          </Link>
          <Link href="/docs" className="hover:text-ink">
            产品文档
          </Link>
          <Link href="/register" className="hover:text-ink">
            免费注册
          </Link>
        </div>
        <ArticleMeta />
      </Section>
      <CtaBanner title="还有问题？注册后直接用示例项目体验" />
    </MarketingShell>
  );
}
