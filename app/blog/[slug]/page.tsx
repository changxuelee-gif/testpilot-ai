import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { BLOG_POSTS, getBlogPost } from '@/lib/marketing-content';
import { ArticleMeta, CtaBanner, Eyebrow, JsonLd, MarketingShell, Section } from '@/components/domain/marketing';

export function generateStaticParams() {
  return BLOG_POSTS.map((post) => ({ slug: post.slug }));
}

export function generateMetadata({ params }: { params: { slug: string } }): Metadata {
  const post = getBlogPost(params.slug);
  if (!post) {
    return { title: '文章不存在' };
  }
  return {
    title: post.title,
    description: post.description,
    alternates: { canonical: `/blog/${post.slug}` },
    openGraph: {
      title: post.title,
      description: post.description,
      type: 'article',
      url: `/blog/${post.slug}`,
      publishedTime: post.datePublished,
      modifiedTime: post.dateModified,
      images: [{ url: '/og-cover.png', width: 1200, height: 630, alt: post.title }],
    },
  };
}

export default function BlogPostPage({ params }: { params: { slug: string } }) {
  const post = getBlogPost(params.slug);
  if (!post) notFound();

  const related = post.related.map((slug) => getBlogPost(slug)).filter(Boolean);
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'TechArticle',
    headline: post.title,
    description: post.description,
    datePublished: post.datePublished,
    dateModified: post.dateModified,
    inLanguage: 'zh-CN',
    keywords: post.tags.join(', '),
    author: { '@type': 'Organization', name: 'TestPilot AI 产品与工程团队' },
  };

  return (
    <MarketingShell>
      <JsonLd data={jsonLd} />
      <div className="border-b border-line bg-sidebar/30">
        <Section className="!py-10 sm:!py-14">
          <Link href="/blog" className="inline-flex items-center gap-1.5 text-[12.5px] text-muted hover:text-ink">
            <ArrowLeft className="h-3.5 w-3.5" /> 返回博客
          </Link>
          <div className="mt-4">
            <Eyebrow>{post.tags.join(' · ')}</Eyebrow>
          </div>
          <h1 className="max-w-4xl text-[28px] font-semibold leading-tight tracking-[-0.03em] text-ink sm:text-[36px]">{post.title}</h1>
          <p className="mt-3 max-w-3xl text-[14px] leading-relaxed text-slate-300">{post.description}</p>
          <p className="mt-3 text-[12px] text-slate-500">
            发布日期 {post.datePublished} · 更新日期 {post.dateModified} · 约 {post.readingMinutes} 分钟阅读
          </p>
        </Section>
      </div>

      <Section className="!py-10">
        <article className="mx-auto max-w-3xl space-y-7">
          {post.sections.map((section, index) => (
            <section key={section.heading || `section-${index}`} className="space-y-3">
              {section.heading ? <h2 className="text-[20px] font-semibold tracking-[-0.01em] text-ink">{section.heading}</h2> : null}
              {section.paragraphs?.map((paragraph) => (
                <p key={paragraph} className="text-[14px] leading-[1.85] text-slate-300">
                  {paragraph}
                </p>
              ))}
              {section.bullets?.length ? (
                <ul className="space-y-2 rounded-card border border-line bg-card p-4">
                  {section.bullets.map((bullet) => (
                    <li key={bullet} className="flex items-start gap-2 text-[13.5px] leading-relaxed text-slate-300">
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-cyan" aria-hidden="true" />
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
              {section.code ? (
                <pre className="overflow-auto rounded-card border border-line bg-canvas p-4 font-mono text-[12px] leading-relaxed text-slate-300">
                  {section.code.content}
                </pre>
              ) : null}
            </section>
          ))}
        </article>

        <div className="mx-auto mt-10 max-w-3xl rounded-card border border-line bg-card p-5">
          <h2 className="text-[15px] font-semibold text-ink">相关阅读</h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {related.map((item) =>
              item ? (
                <Link
                  key={item.slug}
                  href={`/blog/${item.slug}`}
                  className="rounded-control border border-line bg-sidebar/60 px-3 py-2.5 text-[12.5px] leading-relaxed text-slate-300 transition-colors hover:bg-hover hover:text-ink"
                >
                  {item.title}
                  <ArrowRight className="mt-1 h-3.5 w-3.5 text-brand-cyan" />
                </Link>
              ) : null,
            )}
          </div>
          <div className="mt-4 flex flex-wrap gap-4 text-[12.5px] text-muted">
            <Link href="/features/ai-case-generation" className="hover:text-ink">
              AI 用例生成
            </Link>
            <Link href="/features/multi-platform-testing" className="hover:text-ink">
              多端测试执行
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
        </div>
      </Section>
      <CtaBanner />
    </MarketingShell>
  );
}
