import Link from 'next/link';
import { ChevronLeft, ChevronRight, ChevronRight as CrumbIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export function PageHeader({
  title,
  description,
  actions,
  meta,
  backHref,
  backLabel,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  meta?: React.ReactNode;
  backHref?: string;
  backLabel?: string;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        {backHref ? (
          <Link href={backHref} className="mb-2 inline-flex items-center gap-1 text-[12.5px] text-muted transition-colors hover:text-ink">
            <ChevronLeft className="h-3.5 w-3.5" /> {backLabel || '返回'}
          </Link>
        ) : null}
        <h1 className="text-[24px] font-semibold leading-tight tracking-[-0.02em] text-ink">{title}</h1>
        {description ? <p className="mt-1 max-w-3xl text-[13px] leading-relaxed text-muted">{description}</p> : null}
        {meta ? <div className="mt-2 flex flex-wrap items-center gap-2">{meta}</div> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function Breadcrumbs({ items }: { items: Array<{ label: string; href?: string }> }) {
  return (
    <nav aria-label="面包屑" className="mb-3 flex flex-wrap items-center gap-1.5 text-[12px] text-muted">
      {items.map((item, index) => (
        <span key={`${item.label}-${index}`} className="inline-flex items-center gap-1.5">
          {index > 0 ? <CrumbIcon className="h-3 w-3 text-slate-600" /> : null}
          {item.href ? (
            <Link href={item.href} className="transition-colors hover:text-ink">
              {item.label}
            </Link>
          ) : (
            <span className="text-slate-300">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

export function Pagination({
  page,
  pageSize,
  total,
  basePath,
  searchParams,
}: {
  page: number;
  pageSize: number;
  total: number;
  basePath: string;
  searchParams: Record<string, string | string[] | undefined>;
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (total === 0) return null;
  const buildHref = (target: number) => {
    const params = new URLSearchParams();
    Object.entries(searchParams).forEach(([key, value]) => {
      if (key === 'page' || value === undefined) return;
      params.set(key, Array.isArray(value) ? value[0] : value);
    });
    if (target > 1) params.set('page', String(target));
    const query = params.toString();
    return query ? `${basePath}?${query}` : basePath;
  };
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-[12.5px] text-muted">
      <span className="tabular">
        第 {page} / {totalPages} 页 · 共 {total} 条
      </span>
      <div className="flex items-center gap-1.5">
        <Link
          href={buildHref(Math.max(1, page - 1))}
          aria-disabled={page <= 1}
          className={cn(
            'inline-flex h-8 items-center gap-1 rounded-control border border-line px-2.5 text-ink transition-colors hover:bg-hover',
            page <= 1 && 'pointer-events-none opacity-40',
          )}
        >
          <ChevronLeft className="h-3.5 w-3.5" /> 上一页
        </Link>
        <Link
          href={buildHref(Math.min(totalPages, page + 1))}
          aria-disabled={page >= totalPages}
          className={cn(
            'inline-flex h-8 items-center gap-1 rounded-control border border-line px-2.5 text-ink transition-colors hover:bg-hover',
            page >= totalPages && 'pointer-events-none opacity-40',
          )}
        >
          下一页 <ChevronRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}
