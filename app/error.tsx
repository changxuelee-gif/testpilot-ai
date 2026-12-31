'use client';

import { useEffect } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('[app] unexpected error', error);
  }, [error]);

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-4 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-card border border-danger/40 bg-danger/10 text-red-300">
        <AlertTriangle className="h-5 w-5" />
      </span>
      <h1 className="mt-4 text-[24px] font-semibold text-ink">页面加载出现异常</h1>
      <p className="mt-2 max-w-md text-[13px] leading-relaxed text-muted">
        该错误已记录到浏览器控制台，不会影响其他页面和数据。可以重试当前操作，或返回控制台继续使用。
      </p>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
        <Button onClick={reset}>
          <RotateCcw /> 重试
        </Button>
        <a href="/dashboard" className="text-[12.5px] text-blue-300 hover:text-cyan-300">
          返回质量看板
        </a>
      </div>
    </div>
  );
}
