'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  ArrowLeft,
  FileText,
  Headphones,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  ReceiptText,
  Settings,
  ShieldEllipsis,
  Users,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const NAV_ITEMS = [
  { href: '/admin', label: '平台总览', icon: LayoutDashboard, exact: true },
  { href: '/admin/plans', label: '计费套餐', icon: Package },
  { href: '/admin/customers', label: '客户与团队', icon: Users },
  { href: '/admin/orders', label: '订单与发票', icon: ReceiptText },
  { href: '/admin/tickets', label: '客服工单', icon: Headphones },
  { href: '/admin/content', label: '法务与内容', icon: FileText },
  { href: '/admin/settings', label: '系统设置', icon: Settings },
  { href: '/admin/monitoring', label: '监控与日志', icon: Activity },
];

export function AdminShell({ user, children }: { user: { name: string; email: string }; children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  async function logout() {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // 忽略退出请求异常，仍跳转登录页
    }
    window.location.href = '/login';
  }

  const isActive = (href: string, exact?: boolean) => (exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));

  const nav = (
    <nav aria-label="管理后台导航" className="flex-1 space-y-1 overflow-y-auto px-2.5 py-4">
      <div className="px-2.5 pb-1.5 text-[10.5px] font-medium uppercase tracking-[0.08em] text-slate-500">平台管理后台</div>
      <ul className="space-y-0.5">
        {NAV_ITEMS.map((item) => {
          const active = isActive(item.href, item.exact);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex items-center gap-2.5 rounded-control px-2.5 py-2 text-[13px] transition-colors',
                  active ? 'bg-brand/15 text-blue-100' : 'text-slate-400 hover:bg-hover hover:text-ink',
                )}
              >
                <item.icon className={cn('h-4 w-4 shrink-0', active ? 'text-brand-cyan' : 'text-slate-500')} />
                <span className="truncate">{item.label}</span>
                {active ? <span className="ml-auto h-1.5 w-1.5 rounded-full bg-brand-cyan" aria-hidden="true" /> : null}
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="mt-5 border-t border-line pt-4">
        <Link
          href="/dashboard"
          className="flex items-center gap-2.5 rounded-control px-2.5 py-2 text-[13px] text-slate-400 transition-colors hover:bg-hover hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4 text-slate-500" /> 返回用户控制台
        </Link>
      </div>
    </nav>
  );

  return (
    <div className="min-h-screen bg-canvas">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[232px] flex-col border-r border-line bg-sidebar md:flex">
        <div className="flex h-14 items-center gap-2.5 border-b border-line px-4">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-amber-500 to-orange-500 text-white">
            <ShieldEllipsis className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <div className="truncate text-[14px] font-semibold text-ink">TestPilot 管理后台</div>
            <div className="truncate text-[10.5px] text-slate-500">Platform Admin Console</div>
          </div>
        </div>
        {nav}
        <div className="border-t border-line p-3">
          <div className="truncate text-[12px] font-medium text-ink">{user.name}</div>
          <div className="truncate text-[11px] text-muted">{user.email}</div>
          <button
            type="button"
            onClick={() => void logout()}
            className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-control border border-line px-2 py-1.5 text-[12px] text-muted transition-colors hover:bg-hover hover:text-ink"
          >
            <LogOut className="h-3.5 w-3.5" /> 退出登录
          </button>
        </div>
      </aside>

      <div className="md:pl-[232px]">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-canvas/90 px-4 backdrop-blur md:px-6">
          <button
            type="button"
            aria-label="打开导航"
            onClick={() => setMobileOpen(true)}
            className="flex h-8 w-8 items-center justify-center rounded-control border border-line text-muted md:hidden"
          >
            <Menu className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-2 text-[13px] text-muted">
            <ShieldEllipsis className="h-4 w-4 text-amber-400" />
            <span className="hidden sm:inline">平台管理员视角 · 所有配置变更将写入管理员审计日志</span>
            <span className="sm:hidden">管理后台</span>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <Link href="/" className="hidden text-[12px] text-muted hover:text-ink sm:inline">
              官网
            </Link>
            <span className="hidden max-w-[180px] truncate text-[12px] text-muted lg:inline">{user.email}</span>
          </div>
        </header>
        <main className="mx-auto max-w-[1320px] px-4 py-6 md:px-6">{children}</main>
      </div>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 md:hidden">
          <button type="button" aria-label="关闭导航" className="absolute inset-0 bg-black/60" onClick={() => setMobileOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-[260px] flex-col border-r border-line bg-sidebar">
            <div className="flex h-14 items-center justify-between border-b border-line px-4">
              <div className="text-[14px] font-semibold text-ink">管理后台</div>
              <button type="button" aria-label="关闭" onClick={() => setMobileOpen(false)} className="text-muted">
                <X className="h-4 w-4" />
              </button>
            </div>
            {nav}
          </div>
        </div>
      ) : null}
    </div>
  );
}
