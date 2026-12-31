import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { BLOG_POSTS } from '@/lib/marketing-content';
import { ArticleMeta, CtaBanner, Eyebrow, MarketingShell, Section } from '@/components/domain/marketing';

const TITLE = '测试实践博客';
const DESCRIPTION = 'TestPilot AI 博客：多端测试报告模板、接口测试清单、CI/CD 质量门禁接入与缺陷管理实践。';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/blog' },
};

export default function BlogIndexPage() {
  return (
    <MarketingShell>
      <div className="border-b border-line bg-sidebar/30">
        <Section className="!py-12 sm:!py-16">
          <Eyebrow>博客</Eyebrow>
          <h1 className="max-w-4xl text-[30px] font-semibold leading-tight tracking-[-0.03em] text-ink sm:text-[38px]">
            测试报告、接口清单与 CI/CD 接入实践
          </h1>
          <p className="mt-4 max-w-3xl text-[14px] leading-relaxed text-slate-300">{DESCRIPTION}</p>
        </Section>
      </div>

      <Section>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {BLOG_POSTS.map((post) => (
            <article key={post.slug} className="flex flex-col rounded-card border border-line bg-card p-5">
              <div className="flex flex-wrap gap-1.5">
                {post.tags.map((tag) => (
                  <span key={tag} className="rounded-full border border-line bg-sidebar/70 px-2 py-0.5 text-[11px] text-slate-300">
                    {tag}
                  </span>
                ))}
              </div>
              <h2 className="mt-3 text-[17px] font-semibold leading-snug text-ink">
                <Link href={`/blog/${post.slug}`} className="hover:text-cyan-200">
                  {post.title}
                </Link>
              </h2>
              <p className="mt-2 flex-1 text-[13px] leading-relaxed text-muted">{post.description}</p>
              <div className="mt-3 text-[11.5px] text-slate-500">
                发布 {post.datePublished} · 更新 {post.dateModified} · 约 {post.readingMinutes} 分钟
              </div>
              <Link href={`/blog/${post.slug}`} className="mt-3 inline-flex items-center gap-1 text-[12.5px] text-blue-300 hover:text-cyan-300">
                阅读全文 <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </article>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap gap-4 text-[12.5px] text-muted">
          <Link href="/docs" className="hover:text-ink">
            产品文档
          </Link>
          <Link href="/features/ai-case-generation" className="hover:text-ink">
            AI 用例生成
          </Link>
          <Link href="/features/multi-platform-testing" className="hover:text-ink">
            多端测试执行
          </Link>
          <Link href="/solutions/ci-cd-testing" className="hover:text-ink">
            CI/CD 方案
          </Link>
          <Link href="/faq" className="hover:text-ink">
            常见问题
          </Link>
        </div>
        <ArticleMeta />
      </Section>
      <CtaBanner />
    </MarketingShell>
  );
}
