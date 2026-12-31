import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Eyebrow, MarketingShell, Section } from '@/components/domain/marketing';
import { prisma } from '@/lib/db/prisma';
import { DEFAULT_LEGAL_DOCS } from '@/lib/legal-defaults';
import { renderMarkdown } from '@/lib/markdown';

export const dynamic = 'force-dynamic';

const DOC_LINKS = [
  { slug: 'terms', label: '服务条款' },
  { slug: 'privacy', label: '隐私政策' },
  { slug: 'dpa', label: '数据处理协议' },
  { slug: 'cookies', label: 'Cookie 政策' },
  { slug: 'refund', label: '退款与订阅政策' },
];

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const doc =
    (await prisma.legalDocument.findFirst({ where: { slug: params.slug, published: true } }).catch(() => null)) ||
    DEFAULT_LEGAL_DOCS.find((item) => item.slug === params.slug);
  if (!doc) return { title: '法务文档未找到' };
  return {
    title: doc.title,
    description: `${doc.title}（版本 ${doc.version}）`,
    alternates: { canonical: `/legal/${doc.slug}` },
  };
}

export default async function LegalPage({ params }: { params: { slug: string } }) {
  const record = await prisma.legalDocument.findFirst({ where: { slug: params.slug, published: true } }).catch(() => null);
  const fallback = DEFAULT_LEGAL_DOCS.find((item) => item.slug === params.slug);
  if (!record && !fallback) notFound();
  const title = record?.title || fallback?.title || '';
  const version = record?.version || fallback?.version || '1.0';
  const contentMd = record?.contentMd || fallback?.contentMd || '';
  const effectiveAt = record?.effectiveAt ? new Date(record.effectiveAt).toLocaleDateString('zh-CN') : null;
  const html = renderMarkdown(contentMd);

  return (
    <MarketingShell>
      <Section>
        <div className="grid gap-8 lg:grid-cols-[200px_1fr]">
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <div className="text-[11px] font-medium uppercase tracking-[0.08em] text-slate-500">法务与合规</div>
            <ul className="mt-2.5 space-y-1.5 text-[13px]">
              {DOC_LINKS.map((item) => (
                <li key={item.slug}>
                  <Link
                    href={`/legal/${item.slug}`}
                    className={item.slug === params.slug ? 'font-medium text-cyan-300' : 'text-muted hover:text-ink'}
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
            <div className="mt-5 space-y-1.5 text-[12px] text-muted">
              <Link href="/sla" className="block hover:text-ink">
                SLA 与服务等级
              </Link>
              <Link href="/status" className="block hover:text-ink">
                服务状态
              </Link>
              <Link href="/support" className="block hover:text-ink">
                客服与工单
              </Link>
            </div>
          </aside>
          <article className="min-w-0 max-w-3xl">
            <Eyebrow>法务文档</Eyebrow>
            <h1 className="text-[28px] font-semibold tracking-[-0.02em] text-ink">{title}</h1>
            <p className="mt-2 text-[12px] text-slate-500">
              版本 v{version}
              {effectiveAt ? ` · 生效日期 ${effectiveAt}` : ''} · 适用域名 test.tengxiangtech.com
            </p>
            <div
              className="legal-content mt-6 space-y-3 text-[13.5px] leading-[1.8] text-slate-300 [&_a]:text-blue-300 [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-line [&_blockquote]:pl-3 [&_blockquote]:text-muted [&_code]:rounded [&_code]:bg-sidebar [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-[12px] [&_h1]:text-[20px] [&_h1]:font-semibold [&_h1]:text-ink [&_h2]:mt-6 [&_h2]:text-[17px] [&_h2]:font-semibold [&_h2]:text-ink [&_h3]:mt-4 [&_h3]:text-[14.5px] [&_h3]:font-medium [&_h3]:text-ink [&_li]:ml-4 [&_ol]:list-decimal [&_p]:text-slate-300 [&_strong]:text-ink [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-line [&_td]:px-2 [&_td]:py-1.5 [&_th]:border [&_th]:border-line [&_th]:bg-sidebar [&_th]:px-2 [&_th]:py-1.5 [&_th]:text-left [&_ul]:list-disc"
              dangerouslySetInnerHTML={{ __html: html }}
            />
            <p className="mt-8 rounded-card border border-line bg-card/70 p-3 text-[12px] leading-relaxed text-muted">
              如对本文档内容有疑问，可通过客服工单或站点公布的联系邮箱与我们联系。您也可以在{' '}
              <Link href="/settings/privacy" className="text-blue-300 hover:text-cyan-300">
                控制台 - 隐私与数据
              </Link>{' '}
              中导出个人数据或提交数据删除 / 更正请求。
            </p>
          </article>
        </div>
      </Section>
    </MarketingShell>
  );
}
