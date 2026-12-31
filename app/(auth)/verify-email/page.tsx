'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { ArrowRight, CheckCircle2, Loader2, MailCheck, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';

function VerifyContent() {
  const searchParams = useSearchParams();
  const tokenFromUrl = searchParams.get('token') || '';
  const [token, setToken] = useState(tokenFromUrl);
  const [state, setState] = useState<'idle' | 'loading' | 'done' | 'error'>(tokenFromUrl ? 'loading' : 'idle');
  const [message, setMessage] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [resending, setResending] = useState(false);
  const [devVerifyUrl, setDevVerifyUrl] = useState<string | null>(null);

  async function verify(rawToken: string) {
    if (!rawToken.trim()) {
      setState('error');
      setMessage('缺少验证令牌，请从邮件链接进入或重新发送验证邮件');
      return;
    }
    setState('loading');
    try {
      const response = await fetch('/api/auth/verify-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: rawToken.trim() }),
      });
      const payload = (await response.json()) as { error?: { message?: string } };
      if (!response.ok) {
        setState('error');
        setMessage(payload.error?.message || '邮箱验证失败，链接可能已过期');
        return;
      }
      setState('done');
      toast.success('邮箱验证成功，现在可以登录');
    } catch {
      setState('error');
      setMessage('无法连接服务，请检查网络后重试');
    }
  }

  useEffect(() => {
    if (tokenFromUrl) void verify(tokenFromUrl);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function resend() {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setMessage('请输入有效的注册邮箱');
      return;
    }
    setResending(true);
    setMessage(null);
    try {
      const response = await fetch('/api/auth/verify-email/resend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const payload = (await response.json()) as { data?: { message?: string; devVerifyUrl?: string }; error?: { message?: string } };
      if (!response.ok) {
        setMessage(payload.error?.message || '发送失败，请稍后重试');
        return;
      }
      toast.success(payload.data?.message || '验证邮件已发送');
      setDevVerifyUrl(payload.data?.devVerifyUrl || null);
    } catch {
      setMessage('无法连接服务，请检查网络后重试');
    } finally {
      setResending(false);
    }
  }

  const verifying = state === 'loading';

  return (
    <div>
      {verifying ? (
        <>
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-line bg-card text-blue-200">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
          <h1 className="mt-4 text-[24px] font-semibold leading-tight text-ink">正在验证邮箱…</h1>
          <p className="mt-2 text-[13px] text-muted">请稍候，正在校验您的验证链接。</p>
        </>
      ) : state === 'done' ? (
        <>
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-300">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <h1 className="mt-4 text-[24px] font-semibold leading-tight text-ink">邮箱验证成功</h1>
          <p className="mt-2 text-[13px] text-muted">您的邮箱已完成验证，现在可以使用账号登录控制台。</p>
          <Link href="/login" className="mt-6 inline-flex">
            <Button>
              前往登录 <ArrowRight />
            </Button>
          </Link>
        </>
      ) : (
        <>
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-line bg-card text-blue-200">
            <MailCheck className="h-5 w-5" />
          </div>
          <h1 className="mt-4 text-[24px] font-semibold leading-tight text-ink">验证您的邮箱</h1>
          <p className="mt-2 text-[13px] leading-relaxed text-muted">
            如果验证链接无法自动识别，可手动粘贴邮件中的验证令牌，或重新发送验证邮件。
          </p>
          {message ? (
            <div role="alert" className="mt-4 rounded-control border border-danger/35 bg-danger/10 px-3 py-2 text-[12.5px] text-red-200">
              {message}
            </div>
          ) : null}
          <div className="mt-5 space-y-4">
            <div>
              <Label htmlFor="ve-token">验证令牌</Label>
              <Input id="ve-token" value={token} onChange={(event) => setToken(event.target.value)} placeholder="粘贴邮件中的 token 参数" />
              <Button className="mt-2 w-full" disabled={verifying} onClick={() => verify(token)}>
                验证邮箱
              </Button>
            </div>
            <div className="border-t border-line pt-4">
              <Label htmlFor="ve-email">重新发送验证邮件</Label>
              <Input
                id="ve-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="注册邮箱"
              />
              <Button variant="secondary" className="mt-2 w-full" disabled={resending} onClick={resend}>
                {resending ? <Loader2 className="animate-spin" /> : <RefreshCw />} 重新发送
              </Button>
              {devVerifyUrl ? (
                <a href={devVerifyUrl} className="mt-2 block break-all text-[11.5px] text-blue-300 underline">
                  {devVerifyUrl}
                </a>
              ) : null}
            </div>
          </div>
        </>
      )}
      <p className="mt-6 text-center text-[13px] text-muted">
        <Link href="/login" className="link">
          返回登录
        </Link>
      </p>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-card bg-hover/60" />}>
      <VerifyContent />
    </Suspense>
  );
}
