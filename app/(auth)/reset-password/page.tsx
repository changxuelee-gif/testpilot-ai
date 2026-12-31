'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { ArrowRight, CheckCircle2, Loader2, LockKeyhole } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';

function ResetForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [token, setToken] = useState(searchParams.get('token') || '');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!token.trim()) return setError('缺少重置令牌，请从邮件中的链接进入');
    if (password.length < 8) return setError('新密码至少 8 位');
    if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return setError('新密码需同时包含字母与数字');
    if (password !== confirm) return setError('两次输入的密码不一致');
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: token.trim(), password }),
      });
      const payload = (await response.json()) as { error?: { message?: string } };
      if (!response.ok) {
        setError(payload.error?.message || '密码重置失败，链接可能已失效');
        return;
      }
      setDone(true);
      toast.success('密码已重置，请使用新密码登录');
      setTimeout(() => router.push('/login'), 1500);
    } catch {
      setError('无法连接服务，请检查网络后重试');
    } finally {
      setLoading(false);
    }
  }

  if (done) {
    return (
      <div>
        <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-300">
          <CheckCircle2 className="h-5 w-5" />
        </div>
        <h1 className="mt-4 text-[24px] font-semibold leading-tight text-ink">密码已重置</h1>
        <p className="mt-2 text-[13px] leading-relaxed text-muted">正在前往登录页，您也可以点击下方按钮手动登录。</p>
        <Link href="/login" className="mt-6 inline-flex">
          <Button>
            前往登录 <ArrowRight />
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-[24px] font-semibold leading-tight text-ink">设置新密码</h1>
      <p className="mt-1.5 text-[13px] text-muted">请设置至少 8 位且包含字母与数字的新密码。</p>
      <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
        <div>
          <Label htmlFor="rp-token">重置令牌</Label>
          <Input id="rp-token" value={token} onChange={(event) => setToken(event.target.value)} placeholder="从邮件链接自动带入" />
        </div>
        <div>
          <Label htmlFor="rp-password">新密码</Label>
          <Input id="rp-password" type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} />
        </div>
        <div>
          <Label htmlFor="rp-confirm">确认新密码</Label>
          <Input id="rp-confirm" type="password" autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} />
        </div>
        {error ? (
          <div role="alert" className="rounded-control border border-danger/35 bg-danger/10 px-3 py-2 text-[12.5px] text-red-200">
            {error}
          </div>
        ) : null}
        <Button type="submit" className="w-full" size="lg" disabled={loading}>
          {loading ? <Loader2 className="animate-spin" /> : <LockKeyhole />}
          {loading ? '正在重置…' : '确认重置密码'}
        </Button>
      </form>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-card bg-hover/60" />}>
      <ResetForm />
    </Suspense>
  );
}
