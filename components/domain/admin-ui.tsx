'use client';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function AdminHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-[22px] font-semibold text-ink">{title}</h1>
        {description ? <p className="mt-1 max-w-3xl text-[12.5px] leading-relaxed text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function Pill({ tone = 'muted', children }: { tone?: 'muted' | 'blue' | 'green' | 'amber' | 'red' | 'violet'; children: React.ReactNode }) {
  const map: Record<string, string> = {
    muted: 'border-line bg-sidebar/60 text-muted',
    blue: 'border-blue-500/30 bg-blue-500/10 text-blue-200',
    green: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200',
    amber: 'border-amber-500/30 bg-amber-500/10 text-amber-200',
    red: 'border-red-500/30 bg-red-500/10 text-red-200',
    violet: 'border-violet-500/30 bg-violet-500/10 text-violet-200',
  };
  return <span className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px]', map[tone])}>{children}</span>;
}

export function AdminError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-card border border-danger/35 bg-danger/10 px-4 py-3 text-[12.5px] text-red-200">
      {message}
      {onRetry ? (
        <Button variant="secondary" size="sm" className="ml-3" onClick={onRetry}>
          重试
        </Button>
      ) : null}
    </div>
  );
}

export function AdminEmpty({ children }: { children: React.ReactNode }) {
  return <div className="p-6 text-center text-[12.5px] text-muted">{children}</div>;
}

export function AdminLoading() {
  return (
    <div className="space-y-3">
      <div className="h-24 animate-pulse rounded-card bg-hover/60" />
      <div className="h-64 animate-pulse rounded-card bg-hover/60" />
    </div>
  );
}

export const SELECT_CLASS =
  'h-9 rounded-control border border-line bg-card px-3 text-[13px] text-ink outline-none focus:border-brand';

export const TEXTAREA_CLASS =
  'w-full rounded-control border border-line bg-card px-3 py-2 text-[13px] leading-relaxed text-ink outline-none placeholder:text-slate-600 focus:border-brand';

export const TABLE_CLASS = 'w-full min-w-[760px] text-left text-[12.5px]';
export const THEAD_CLASS = 'bg-sidebar/40 text-[11.5px] text-muted';
export const TH_CLASS = 'px-4 py-2.5 font-medium';
export const TD_CLASS = 'px-4 py-3';
