'use client';

import { useEffect } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function ConsoleError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('[console] page error', error);
  }, [error]);

  return (
    <div className="console-card flex flex-col items-center justify-center px-4 py-14 text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-card border border-danger/40 bg-danger/10 text-red-300">
        <AlertTriangle className="h-5 w-5" />
      </span>
      <h1 className="mt-3 text-[18px] font-semibold text-ink">此页面加载失败</h1>
      <p className="mt-1.5 max-w-md text-[13px] leading-relaxed text-muted">
        页面渲染时出现异常。你可以点击重试；如果持续失败，请刷新页面或返回质量看板。其他模块与已有数据不受影响。
      </p>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        <Button size="sm" onClick={reset}>
          <RotateCcw /> 重试加载
        </Button>
        <a href="/dashboard" className="text-[12.5px] text-blue-300 hover:text-cyan-300">
          返回质量看板
        </a>
      </div>
    </div>
  );
}
