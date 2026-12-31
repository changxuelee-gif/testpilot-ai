import Link from 'next/link';
import { Compass } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';

export default function NotFoundPage() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-4 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-card border border-line bg-card text-brand-cyan">
        <Compass className="h-5 w-5" />
      </span>
      <h1 className="mt-4 text-[24px] font-semibold text-ink">页面不存在或无权访问</h1>
      <p className="mt-2 max-w-md text-[13px] leading-relaxed text-muted">
        你访问的页面可能已被删除、链接有误，或对应的项目 / 报告不属于当前账号所在的团队范围。
      </p>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
        <Link href="/dashboard" className={buttonVariants({ size: 'md' })}>
          返回质量看板
        </Link>
        <Link href="/" className={buttonVariants({ variant: 'outline', size: 'md' })}>
          回到产品首页
        </Link>
      </div>
    </div>
  );
}
