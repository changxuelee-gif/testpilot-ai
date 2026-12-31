'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ArrowRight, Loader2, MailCheck, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';

export default function RegisterPage() {
  const router = useRouter();
  const [form, setForm] = useState({ name: '', email: '', teamName: '', password: '', confirm: '' });
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [pendingVerify, setPendingVerify] = useState<{ email: string; message: string; devVerifyUrl?: string } | null>(null);

  function update(key: keyof typeof form, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (form.name.trim().length < 2) return setError('请输入至少 2 个字符的姓名');
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) return setError('请输入有效的邮箱地址');
    if (form.teamName.trim().length < 2) return setError('团队名称至少 2 个字符');
    if (form.password.length < 8) return setError('密码至少 8 位');
    if (!/[A-Za-z]/.test(form.password) || !/\d/.test(form.password)) return setError('密码需同时包含字母与数字');
    if (form.password !== form.confirm) return setError('两次输入的密码不一致');
    if (!accepted) return setError('请阅读并勾选同意服务条款与隐私政策');
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name.trim(),
          email: form.email.trim(),
          teamName: form.teamName.trim(),
          password: form.password,
          acceptTerms: accepted,
        }),
      });
      const payload = (await response.json()) as {
        data?: { requiresVerification?: boolean; email?: string; message?: string; devVerifyUrl?: string };
        error?: { code?: string; message?: string; details?: Array<{ message: string }> };
      };
      if (!response.ok) {
        setError(payload.error?.details?.[0]?.message || payload.error?.message || '注册失败，请稍后重试');
        return;
      }
      if (payload.data?.requiresVerification) {
        setPendingVerify({
          email: payload.data.email || form.email.trim(),
          message: payload.data.message || '注册成功，请前往邮箱完成验证后登录',
          devVerifyUrl: payload.data.devVerifyUrl,
        });
        return;
      }
      toast.success('注册成功，已为你创建团队并登录');
      router.replace('/dashboard');
      router.refresh();
    } catch {
      setError('无法连接服务，请检查网络后重试');
    } finally {
      setLoading(false);
    }
  }

  if (pendingVerify) {
    return (
      <div>
        <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-300">
          <MailCheck className="h-5 w-5" />
        </div>
        <h1 className="mt-4 text-[24px] font-semibold leading-tight text-ink">请验证您的邮箱</h1>
        <p className="mt-2 text-[13px] leading-relaxed text-muted">
          {pendingVerify.message}：<span className="font-medium text-ink">{pendingVerify.email}</span>
        </p>
        {pendingVerify.devVerifyUrl ? (
          <div className="mt-4 rounded-card border border-line bg-card/70 p-4">
            <div className="text-[12px] font-medium text-ink">开发环境验证链接（生产环境不会显示）</div>
            <a href={pendingVerify.devVerifyUrl} className="mt-1 block break-all text-[12px] text-blue-300 underline">
              {pendingVerify.devVerifyUrl}
            </a>
          </div>
        ) : null}
        <div className="mt-6 flex flex-wrap gap-2">
          <Link href="/verify-email" className="inline-flex">
            <Button variant="secondary">重新输入验证链接</Button>
          </Link>
          <Link href="/login" className="inline-flex">
            <Button>
              前往登录 <ArrowRight />
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-[24px] font-semibold leading-tight text-ink">注册并创建团队</h1>
      <p className="mt-1.5 text-[13px] text-muted">默认成为团队所有者（OWNER），可邀请成员并分配角色。</p>
      <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="reg-name">姓名</Label>
            <Input id="reg-name" value={form.name} onChange={(e) => update('name', e.target.value)} placeholder="例如：陈知行" autoComplete="name" />
          </div>
          <div>
            <Label htmlFor="reg-team">团队名称</Label>
            <Input id="reg-team" value={form.teamName} onChange={(e) => update('teamName', e.target.value)} placeholder="例如：质量保障团队" />
          </div>
        </div>
        <div>
          <Label htmlFor="reg-email">邮箱</Label>
          <Input id="reg-email" type="email" autoComplete="email" value={form.email} onChange={(e) => update('email', e.target.value)} placeholder="name@company.com" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="reg-password">密码（至少 8 位，含字母与数字）</Label>
            <Input id="reg-password" type="password" autoComplete="new-password" value={form.password} onChange={(e) => update('password', e.target.value)} placeholder="设置登录密码" />
          </div>
          <div>
            <Label htmlFor="reg-confirm">确认密码</Label>
            <Input id="reg-confirm" type="password" autoComplete="new-password" value={form.confirm} onChange={(e) => update('confirm', e.target.value)} placeholder="再次输入密码" />
          </div>
        </div>
        <label className="flex items-start gap-2 text-[12.5px] leading-relaxed text-muted">
          <input
            type="checkbox"
            checked={accepted}
            onChange={(e) => setAccepted(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-line bg-card"
          />
          <span>
            我已阅读并同意{' '}
            <Link href="/legal/terms" target="_blank" className="text-blue-300 hover:text-cyan-300">
              《服务条款》
            </Link>
            、
            <Link href="/legal/privacy" target="_blank" className="text-blue-300 hover:text-cyan-300">
              《隐私政策》
            </Link>
            与
            <Link href="/legal/dpa" target="_blank" className="text-blue-300 hover:text-cyan-300">
              《数据处理协议》
            </Link>
            ，并了解注册信息将用于账号与团队服务。
          </span>
        </label>
        {error ? (
          <div role="alert" className="rounded-control border border-danger/35 bg-danger/10 px-3 py-2 text-[12.5px] text-red-200">
            {error}
          </div>
        ) : null}
        <Button type="submit" className="w-full" size="lg" disabled={loading}>
          {loading ? <Loader2 className="animate-spin" /> : <UserPlus />}
          {loading ? '正在创建…' : '注册并进入控制台'}
        </Button>
      </form>
      <p className="mt-6 text-center text-[13px] text-muted">
        已有账号？{' '}
        <Link href="/login" className="link inline-flex items-center gap-1">
          返回登录 <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </p>
    </div>
  );
}
