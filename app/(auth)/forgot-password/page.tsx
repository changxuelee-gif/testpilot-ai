'use client';

import { useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { ArrowRight, KeyRound, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [devResetUrl, setDevResetUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('请输入有效的邮箱地址');
      return;
    }
    setLoading(true);
    setError(null);
    setMessage(null);
    setDevResetUrl(null);
    try {
      const response = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const payload = (await response.json()) as {
        data?: { message?: string; devResetUrl?: string };
        error?: { message?: string };
      };
      if (!response.ok) {
        setError(payload.error?.message || '请求失败，请稍后重试');
        return;
      }
      setMessage(payload.data?.message || '如果该邮箱已注册，我们已发送重置密码链接，请查收邮件。');
      setDevResetUrl(payload.data?.devResetUrl || null);
      toast.success('重置邮件请求已提交');
    } catch {
      setError('无法连接服务，请检查网络后重试');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <h1 className="text-[24px] font-semibold leading-tight text-ink">找回密码</h1>
      <p className="mt-1.5 text-[13px] text-muted">输入注册邮箱，我们将发送一次性密码重置链接（30 分钟内有效）。</p>
      <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
        <div>
          <Label htmlFor="fp-email">注册邮箱</Label>
          <Input
            id="fp-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="name@company.com"
          />
        </div>
        {error ? (
          <div role="alert" className="rounded-control border border-danger/35 bg-danger/10 px-3 py-2 text-[12.5px] text-red-200">
            {error}
          </div>
        ) : null}
        {message ? (
          <div role="status" className="rounded-control border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[12.5px] text-emerald-200">
            {message}
            {devResetUrl ? (
              <a href={devResetUrl} className="mt-2 block break-all text-[11.5px] text-blue-300 underline">
                {devResetUrl}
              </a>
            ) : null}
          </div>
        ) : null}
        <Button type="submit" className="w-full" size="lg" disabled={loading}>
          {loading ? <Loader2 className="animate-spin" /> : <KeyRound />}
          {loading ? '正在发送…' : '发送重置链接'}
        </Button>
      </form>
      <p className="mt-6 text-center text-[13px] text-muted">
        <Link href="/login" className="link inline-flex items-center gap-1">
          返回登录 <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </p>
    </div>
  );
}
