'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ArrowRight, Loader2, LogIn, MailCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';

const DEMO = { email: 'demo@aitest.local', password: 'Demo12345!' };
const SHOW_DEMO = process.env.NODE_ENV !== 'production';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [devVerifyUrl, setDevVerifyUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!email.trim() || !password) {
      setError('请输入邮箱与密码');
      return;
    }
    setLoading(true);
    setError(null);
    setErrorCode(null);
    setDevVerifyUrl(null);
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const payload = (await response.json()) as {
        data?: { user?: { name?: string; isPlatformAdmin?: boolean } };
        error?: { code?: string; message?: string };
      };
      if (!response.ok) {
        setErrorCode(payload.error?.code || null);
        setError(payload.error?.message || '登录失败，请稍后重试');
        return;
      }
      toast.success(`欢迎回来，${payload.data?.user?.name || '测试工程师'}`);
      router.replace('/dashboard');
      router.refresh();
    } catch {
      setError('无法连接服务，请检查网络后重试');
    } finally {
      setLoading(false);
    }
  }

  async function resendVerification() {
    if (!email.trim()) {
      setError('请先填写注册邮箱');
      return;
    }
    setResending(true);
    try {
      const response = await fetch('/api/auth/verify-email/resend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const payload = (await response.json()) as { data?: { message?: string; devVerifyUrl?: string }; error?: { message?: string } };
      if (!response.ok) {
        setError(payload.error?.message || '发送验证邮件失败');
        return;
      }
      toast.success(payload.data?.message || '验证邮件已重新发送，请查收');
      if (payload.data?.devVerifyUrl) setDevVerifyUrl(payload.data.devVerifyUrl);
    } catch {
      setError('无法连接服务，请检查网络后重试');
    } finally {
      setResending(false);
    }
  }

  return (
    <div>
      <h1 className="text-[24px] font-semibold leading-tight text-ink">登录控制台</h1>
      <p className="mt-1.5 text-[13px] text-muted">使用团队账号进入 AI 多端质量测试工作台。</p>

      <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
        <div>
          <Label htmlFor="login-email">邮箱</Label>
          <Input
            id="login-email"
            type="email"
            autoComplete="email"
            placeholder="name@company.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-invalid={Boolean(error)}
          />
        </div>
        <div>
          <div className="flex items-center justify-between">
            <Label htmlFor="login-password">密码</Label>
            <Link href="/forgot-password" className="text-[12px] text-blue-300 hover:text-cyan-300">
              忘记密码？
            </Link>
          </div>
          <Input
            id="login-password"
            type="password"
            autoComplete="current-password"
            placeholder="请输入登录密码"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            aria-invalid={Boolean(error)}
          />
        </div>
        {error ? (
          <div role="alert" className="rounded-control border border-danger/35 bg-danger/10 px-3 py-2 text-[12.5px] text-red-200">
            {error}
            {errorCode === 'EMAIL_NOT_VERIFIED' ? (
              <div className="mt-2 space-y-1.5">
                <Button type="button" variant="secondary" size="sm" disabled={resending} onClick={resendVerification}>
                  {resending ? <Loader2 className="animate-spin" /> : <MailCheck />} 重新发送验证邮件
                </Button>
                {devVerifyUrl ? (
                  <a href={devVerifyUrl} className="block break-all text-[11.5px] text-blue-300 underline">
                    {devVerifyUrl}
                  </a>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
        <Button type="submit" className="w-full" size="lg" disabled={loading}>
          {loading ? <Loader2 className="animate-spin" /> : <LogIn />}
          {loading ? '正在登录…' : '登录'}
        </Button>
      </form>

      {SHOW_DEMO ? (
        <div className="mt-5 rounded-card border border-line bg-card/70 p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[12.5px] font-medium text-ink">演示账号（仅本地开发环境显示）</div>
              <div className="mt-0.5 font-mono text-[12px] text-muted">demo@aitest.local / Demo12345!</div>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setEmail(DEMO.email);
                setPassword(DEMO.password);
                setError(null);
              }}
            >
              一键填入
            </Button>
          </div>
          <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
            其他演示角色：admin@aitest.local（管理员）、tester@aitest.local（测试负责人）、viewer@aitest.local（只读），密码相同；other@aitest.local 属于另一个团队，用于验证租户隔离。demo 与 admin 同时为平台管理员，可进入 /admin 后台。
          </p>
        </div>
      ) : null}

      <p className="mt-6 text-center text-[13px] text-muted">
        还没有账号？{' '}
        <Link href="/register" className="link inline-flex items-center gap-1">
          注册并创建团队 <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </p>
      <p className="mt-2 text-center text-[12px] text-slate-500">
        <Link href="/" className="hover:text-ink">
          返回官网
        </Link>
        <span className="mx-1.5">·</span>
        <Link href="/legal/terms" className="hover:text-ink">
          服务条款
        </Link>
        <span className="mx-1.5">·</span>
        <Link href="/legal/privacy" className="hover:text-ink">
          隐私政策
        </Link>
      </p>
    </div>
  );
}
