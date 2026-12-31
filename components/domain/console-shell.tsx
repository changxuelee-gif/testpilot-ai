'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import {
  AppWindow,
  Bug,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  CreditCard,
  FileBarChart2,
  FolderKanban,
  Headphones,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  Plug,
  ScrollText,
  ShieldCheck,
  ShieldEllipsis,
  Smartphone,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { initials } from '@/lib/format';
import { ROLE_LABELS } from '@/lib/constants';
import { RoleBadge } from '@/components/domain/status-badge';

export interface ShellUser {
  id: string;
  name: string;
  email: string;
}

export interface ShellTeam {
  id: string;
  name: string;
  role: string;
}

export interface ShellProject {
  id: string;
  name: string;
  key: string;
}

const NAV_GROUPS: Array<{
  label: string;
  items: Array<{ href: string; label: string; icon: React.ComponentType<{ className?: string }> }>;
}> = [
  {
    label: '工作台',
    items: [
      { href: '/dashboard', label: '质量看板', icon: LayoutDashboard },
      { href: '/projects', label: '项目', icon: FolderKanban },
    ],
  },
  {
    label: '测试资产',
    items: [
      { href: '/apps', label: '应用管理', icon: AppWindow },
      { href: '/cases', label: '测试用例', icon: ListChecks },
    ],
  },
  {
    label: '执行与质量',
    items: [
      { href: '/tasks', label: '测试任务', icon: ClipboardList },
      { href: '/reports', label: '质量报告', icon: FileBarChart2 },
      { href: '/defects', label: '缺陷跟踪', icon: Bug },
      { href: '/devices', label: '设备资源', icon: Smartphone },
      { href: '/integrations', label: '集成中心', icon: Plug },
    ],
  },
  {
    label: '订阅与服务',
    items: [
      { href: '/billing', label: '计费与订阅', icon: CreditCard },
      { href: '/support', label: '支持与 SLA', icon: Headphones },
      { href: '/settings/privacy', label: '隐私与数据', icon: ShieldCheck },
    ],
  },
  {
    label: '团队设置',
    items: [
      { href: '/settings/team', label: '团队与成员', icon: Users },
      { href: '/settings/audit', label: '审计日志', icon: ScrollText },
      { href: '/settings/profile', label: '个人资料', icon: UserCircle },
    ],
  },
];

const ADMIN_NAV_GROUP = {
  label: '平台管理',
  items: [{ href: '/admin', label: '管理后台', icon: ShieldEllipsis }],
};

function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('h-8 w-8', className)} aria-hidden="true">
      <defs>
        <linearGradient id="shell-brand-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#22D3EE" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="30" height="30" rx="8" fill="#0B1220" stroke="url(#shell-brand-gradient)" strokeWidth="1.2" />
      <path d="M8 9.5h11v3.4h-3.8V23h-3.4V12.9H8V9.5Z" fill="#EAF1FF" />
      <circle cx="21.8" cy="20.6" r="4" fill="none" stroke="#22D3EE" strokeWidth="1.6" />
      <path d="M21.8 17.9v5.4M19.1 20.6h5.4" stroke="#22D3EE" strokeWidth="1.2" />
    </svg>
  );
}

export function ConsoleShell({
  user,
  team,
  role,
  teams,
  projects,
  isPlatformAdmin = false,
  children,
}: {
  user: ShellUser;
  team: { id: string; name: string; plan: string };
  role: string;
  teams: ShellTeam[];
  projects: ShellProject[];
  isPlatformAdmin?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const projectIdFromPath = pathname.startsWith('/projects/') ? pathname.split('/')[2] : null;
  const selectedProjectId = projectIdFromPath || searchParams.get('projectId') || projects[0]?.id || '';

  function onProjectChange(id: string) {
    const base = pathname.startsWith('/projects/') ? '/dashboard' : pathname;
    if (base === '/projects') {
      router.push(id ? `/projects/${id}` : '/projects');
      return;
    }
    router.push(id ? `${base}?projectId=${encodeURIComponent(id)}` : base);
  }

  async function onTeamChange(teamId: string) {
    if (teamId === team.id) return;
    setBusy(true);
    try {
      const response = await fetch('/api/auth/switch-team', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teamId }),
      });
      if (!response.ok) {
        const payload = (await response.json()) as { error?: { message?: string } };
        toast.error(payload.error?.message || '切换团队失败');
        return;
      }
      window.location.href = '/dashboard';
    } catch {
      toast.error('切换团队失败，请重试');
    } finally {
      setBusy(false);
    }
  }

  async function onLogout() {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // 忽略退出请求异常，仍跳转登录页
    }
    window.location.href = '/login';
  }

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  const navGroups = isPlatformAdmin ? [...NAV_GROUPS, ADMIN_NAV_GROUP] : NAV_GROUPS;

  function renderNav(compact: boolean) {
    return (
      <nav aria-label="控制台导航" className="flex-1 space-y-5 overflow-y-auto px-2.5 py-4">
        {navGroups.map((group) => (
          <div key={group.label}>
            {!compact ? <div className="px-2.5 pb-1.5 text-[10.5px] font-medium uppercase tracking-[0.08em] text-slate-500">{group.label}</div> : null}
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const active = isActive(item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      title={compact ? item.label : undefined}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'flex items-center gap-2.5 rounded-control px-2.5 py-2 text-[13px] transition-colors duration-150',
                        active ? 'bg-brand/15 text-blue-100' : 'text-slate-400 hover:bg-hover hover:text-ink',
                        compact && 'justify-center px-0',
                      )}
                    >
                      <item.icon className={cn('h-4 w-4 shrink-0', active ? 'text-brand-cyan' : 'text-slate-500')} />
                      {!compact ? <span className="truncate">{item.label}</span> : null}
                      {active && !compact ? <span className="ml-auto h-1.5 w-1.5 rounded-full bg-brand-cyan" aria-hidden="true" /> : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    );
  }

  return (
    <div className="min-h-screen bg-canvas">
      {/* 桌面 / 平板侧栏：≥1280 完整，768–1279 可折叠 */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-line bg-sidebar transition-[width] duration-200 md:flex',
          collapsed ? 'md:w-[64px] xl:w-[232px]' : 'w-[232px]',
        )}
      >
        <div className="flex h-14 items-center gap-2 border-b border-line px-3.5">
          <Link href="/dashboard" className="flex min-w-0 items-center gap-2.5">
            <BrandMark />
            <span className={cn('truncate text-[14.5px] font-semibold text-ink', collapsed && 'md:hidden xl:inline')}>
              TestPilot <span className="text-brand-cyan">AI</span>
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((value) => !value)}
            aria-label={collapsed ? '展开侧栏' : '折叠侧栏'}
            className={cn(
              'ml-auto hidden h-7 w-7 shrink-0 items-center justify-center rounded-control border border-line text-muted transition-colors hover:bg-hover hover:text-ink xl:hidden',
              collapsed ? 'md:mt-0 md:flex' : 'md:flex',
              collapsed && 'md:absolute md:right-2 md:top-3.5',
            )}
          >
            {collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
          </button>
        </div>
        <div className={cn('flex-1 overflow-hidden', collapsed && 'md:[&_nav]:px-2')}>{renderNav(collapsed)}</div>
        <div className="border-t border-line p-3">
          <div className={cn('flex items-center gap-2.5', collapsed && 'md:justify-center xl:justify-start')}>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-card text-[12px] font-medium text-blue-200">
              {initials(user.name)}
            </span>
            <div className={cn('min-w-0 flex-1', collapsed && 'md:hidden xl:block')}>
              <div className="truncate text-[12.5px] font-medium text-ink">{user.name}</div>
              <div className="truncate text-[11px] text-muted">{ROLE_LABELS[role] || role}</div>
            </div>
          </div>
        </div>
      </aside>

      {/* 移动端抽屉 */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="导航菜单">
          <button type="button" aria-label="关闭导航" className="absolute inset-0 bg-black/70" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-[268px] flex-col border-r border-line bg-sidebar shadow-2xl">
            <div className="flex h-14 items-center justify-between border-b border-line px-4">
              <Link href="/dashboard" className="flex items-center gap-2.5" onClick={() => setMobileOpen(false)}>
                <BrandMark />
                <span className="text-[14.5px] font-semibold text-ink">
                  TestPilot <span className="text-brand-cyan">AI</span>
                </span>
              </Link>
              <button type="button" onClick={() => setMobileOpen(false)} className="rounded-control p-1.5 text-muted hover:bg-hover hover:text-ink" aria-label="关闭菜单">
                <X className="h-4 w-4" />
              </button>
            </div>
            {renderNav(false)}
          </aside>
        </div>
      ) : null}

      <div className={cn('flex min-h-screen flex-col transition-[padding] duration-200', collapsed ? 'md:pl-[64px] xl:pl-[232px]' : 'md:pl-[232px]')}>
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-canvas/90 px-3 backdrop-blur sm:px-5">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="打开导航菜单"
            className="flex h-8 w-8 items-center justify-center rounded-control border border-line text-muted hover:bg-hover hover:text-ink md:hidden"
          >
            <Menu className="h-4 w-4" />
          </button>

          <div className="flex min-w-0 items-center gap-2">
            <label htmlFor="project-switcher" className="sr-only">
              切换项目
            </label>
            <select
              id="project-switcher"
              value={selectedProjectId}
              onChange={(event) => onProjectChange(event.target.value)}
              className="h-8 max-w-[190px] rounded-control border border-line bg-card px-2 text-[12.5px] text-ink focus:border-brand/70 focus:outline-none sm:max-w-[280px]"
            >
              {projects.length === 0 ? <option value="">暂无项目</option> : null}
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name} · {project.key}
                </option>
              ))}
            </select>
          </div>

          <div className="ml-auto flex items-center gap-2">
            <label htmlFor="team-switcher" className="sr-only">
              切换团队
            </label>
            <select
              id="team-switcher"
              value={team.id}
              disabled={busy}
              onChange={(event) => onTeamChange(event.target.value)}
              className="hidden h-8 max-w-[190px] rounded-control border border-line bg-card px-2 text-[12.5px] text-ink focus:border-brand/70 focus:outline-none sm:block"
              title="切换团队"
            >
              {teams.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
            <span className="hidden sm:inline-flex">
              <RoleBadge role={role} />
            </span>
            {isPlatformAdmin ? (
              <Link
                href="/admin"
                className="hidden h-8 items-center gap-1.5 rounded-control border border-brand/40 bg-brand/10 px-2 text-[12px] text-blue-200 transition-colors hover:bg-brand/20 lg:flex"
                title="平台管理后台"
              >
                <ShieldEllipsis className="h-3.5 w-3.5" /> 管理后台
              </Link>
            ) : null}
            <Link
              href="/settings/profile"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-line bg-card text-[11.5px] font-medium text-blue-200 transition-colors hover:border-brand/60"
              title={`个人资料：${user.name}`}
            >
              {initials(user.name)}
            </Link>
            <button
              type="button"
              onClick={onLogout}
              className="flex h-8 items-center gap-1.5 rounded-control border border-line px-2 text-[12px] text-muted transition-colors hover:border-danger/50 hover:bg-danger/10 hover:text-red-200"
              title="退出登录"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">退出</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-console flex-1 px-3 py-4 sm:px-5 sm:py-5 lg:px-6">
          {children}
        </main>
        <footer className="mx-auto flex w-full max-w-console flex-wrap items-center gap-x-3 gap-y-1 px-4 pb-4 text-[11px] text-slate-500 sm:px-6">
          <span>TestPilot AI · 多端 AI 测试与质量闭环平台 · 数据按团队隔离</span>
          <Link href="/pricing" className="hover:text-slate-300">
            套餐
          </Link>
          <Link href="/sla" className="hover:text-slate-300">
            SLA
          </Link>
          <Link href="/status" className="hover:text-slate-300">
            服务状态
          </Link>
          <Link href="/legal/terms" className="hover:text-slate-300">
            服务条款
          </Link>
          <Link href="/legal/privacy" className="hover:text-slate-300">
            隐私政策
          </Link>
        </footer>
      </div>
    </div>
  );
}
