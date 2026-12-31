'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Loader2, Pencil, RefreshCw, Search, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AdminEmpty, AdminError, AdminHeader, AdminLoading, Pill, SELECT_CLASS, TABLE_CLASS, TD_CLASS, TH_CLASS, THEAD_CLASS } from '@/components/domain/admin-ui';

interface UserRow {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
  isPlatformAdmin: boolean;
  emailVerified: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  memberships: Array<{ role: string; team: { id: string; name: string; plan: string } }>;
}

interface TeamRow {
  id: string;
  name: string;
  slug: string;
  plan: string;
  owner: { id: string; name: string; email: string } | null;
  memberCount: number;
  projectCount: number;
  subscription: { planCode?: string; status?: string; billingCycle?: string; currentPeriodEnd?: string | null } | null;
  createdAt: string;
}

const SUB_LABELS: Record<string, string> = { ACTIVE: '生效中', TRIALING: '试用中', PAST_DUE: '已逾期', CANCELED: '已取消', EXPIRED: '已过期' };

function fmt(value: string | null) {
  if (!value) return '-';
  return new Date(value).toLocaleString('zh-CN', { hour12: false });
}

export default function AdminCustomersPage() {
  const [tab, setTab] = useState<'users' | 'teams'>('users');
  const [users, setUsers] = useState<UserRow[]>([]);
  const [teams, setTeams] = useState<TeamRow[]>([]);
  const [planCodes, setPlanCodes] = useState<Array<{ code: string; name: string }>>([]);
  const [query, setQuery] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [planDraft, setPlanDraft] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = appliedQuery ? `?q=${encodeURIComponent(appliedQuery)}&pageSize=50` : '?pageSize=50';
      const [usersRes, teamsRes, plansRes] = await Promise.all([
        fetch(`/api/admin/users${qs}`, { cache: 'no-store' }),
        fetch(`/api/admin/teams${qs}`, { cache: 'no-store' }),
        fetch('/api/admin/plans', { cache: 'no-store' }),
      ]);
      const usersPayload = (await usersRes.json()) as { data?: UserRow[]; error?: { message?: string } };
      const teamsPayload = (await teamsRes.json()) as { data?: TeamRow[]; error?: { message?: string } };
      const plansPayload = (await plansRes.json()) as { data?: Array<{ code: string; name: string }> };
      if (!usersRes.ok || !teamsRes.ok) {
        setError(usersPayload.error?.message || teamsPayload.error?.message || '加载客户数据失败');
        return;
      }
      setUsers(usersPayload.data || []);
      setTeams(teamsPayload.data || []);
      setPlanCodes((plansPayload.data || []).map((plan) => ({ code: plan.code, name: plan.name })));
    } catch {
      setError('加载客户数据失败，请检查网络');
    } finally {
      setLoading(false);
    }
  }, [appliedQuery]);

  useEffect(() => {
    void load();
  }, [load]);

  async function updateUser(user: UserRow, patch: Record<string, unknown>, successText: string) {
    setBusy(`user:${user.id}`);
    try {
      const response = await fetch(`/api/admin/users/${user.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const payload = (await response.json()) as { error?: { message?: string } };
      if (!response.ok) {
        toast.error(payload.error?.message || '更新用户失败');
        return;
      }
      toast.success(successText);
      await load();
    } catch {
      toast.error('更新失败，请稍后重试');
    } finally {
      setBusy(null);
    }
  }

  async function updateTeamPlan(team: TeamRow) {
    const planCode = planDraft[team.id] || team.plan;
    if (planCode === team.plan) {
      toast.info('套餐未变化');
      return;
    }
    if (!window.confirm(`确定将团队「${team.name}」的套餐从 ${team.plan} 调整为 ${planCode} 吗？将同步更新其订阅记录与周期。`)) return;
    setBusy(`team-plan:${team.id}`);
    try {
      const response = await fetch(`/api/admin/teams/${team.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planCode }),
      });
      const payload = (await response.json()) as { error?: { message?: string } };
      if (!response.ok) {
        toast.error(payload.error?.message || '调整团队套餐失败');
        return;
      }
      toast.success('团队套餐已调整');
      await load();
    } catch {
      toast.error('操作失败，请稍后重试');
    } finally {
      setBusy(null);
    }
  }

  async function renameTeam(team: TeamRow) {
    const name = window.prompt('输入新的团队名称', team.name);
    if (!name || name.trim() === team.name || name.trim().length < 2) return;
    setBusy(`team-name:${team.id}`);
    try {
      const response = await fetch(`/api/admin/teams/${team.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim() }),
      });
      const payload = (await response.json()) as { error?: { message?: string } };
      if (!response.ok) {
        toast.error(payload.error?.message || '重命名团队失败');
        return;
      }
      toast.success('团队名称已更新');
      await load();
    } catch {
      toast.error('操作失败，请稍后重试');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-5">
      <AdminHeader
        title="客户与团队"
        description="管理平台注册用户（启用/停用、平台管理员授权、邮箱验证状态）与团队套餐。团队资产与成员严格按租户隔离。"
        actions={
          <Button variant="outline" size="sm" onClick={() => void load()}>
            <RefreshCw /> 刷新
          </Button>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-control border border-line bg-card p-0.5">
          {(
            [
              { key: 'users', label: `用户（${users.length}）` },
              { key: 'teams', label: `团队（${teams.length}）` },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={tab === item.key ? 'rounded-[6px] bg-brand/20 px-3 py-1.5 text-[12px] text-blue-100' : 'rounded-[6px] px-3 py-1.5 text-[12px] text-muted hover:text-ink'}
            >
              {item.label}
            </button>
          ))}
        </div>
        <form
          className="flex items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            setAppliedQuery(query.trim());
          }}
        >
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜索邮箱 / 姓名 / 团队名" className="h-8 w-[240px] text-[12px]" />
          <Button type="submit" variant="secondary" size="sm">
            <Search /> 搜索
          </Button>
        </form>
      </div>

      {error ? <AdminError message={error} onRetry={() => void load()} /> : null}

      {loading ? (
        <AdminLoading />
      ) : tab === 'users' ? (
        <div className="rounded-card border border-line bg-card">
          {users.length === 0 ? (
            <AdminEmpty>暂无用户</AdminEmpty>
          ) : (
            <div className="overflow-x-auto">
              <table className={TABLE_CLASS}>
                <thead className={THEAD_CLASS}>
                  <tr>
                    <th className={TH_CLASS}>用户</th>
                    <th className={TH_CLASS}>状态</th>
                    <th className={TH_CLASS}>所属团队与角色</th>
                    <th className={TH_CLASS}>最近登录</th>
                    <th className={TH_CLASS}>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((user) => (
                    <tr key={user.id} className="border-t border-line align-top">
                      <td className={TD_CLASS}>
                        <div className="flex items-center gap-1.5 text-[13px] font-medium text-ink">{user.name}</div>
                        <div className="mt-0.5 text-[11.5px] text-muted">{user.email}</div>
                        <div className="mt-0.5 text-[11px] text-slate-500">注册于 {fmt(user.createdAt)}</div>
                      </td>
                      <td className={TD_CLASS}>
                        <div className="flex flex-wrap gap-1">
                          <Pill tone={user.isActive ? 'green' : 'red'}>{user.isActive ? '正常' : '已停用'}</Pill>
                          {user.isPlatformAdmin ? <Pill tone="violet">平台管理员</Pill> : null}
                          <Pill tone={user.emailVerified ? 'blue' : 'amber'}>{user.emailVerified ? '邮箱已验证' : '邮箱未验证'}</Pill>
                        </div>
                      </td>
                      <td className={TD_CLASS}>
                        {user.memberships.length === 0 ? (
                          <span className="text-[11.5px] text-muted">无团队</span>
                        ) : (
                          <div className="space-y-1">
                            {user.memberships.map((m) => (
                              <div key={`${m.team.id}-${m.role}`} className="text-[12px] text-slate-300">
                                {m.team.name} <span className="text-muted">· {m.role} · {m.team.plan}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className={TD_CLASS + ' text-muted'}>{fmt(user.lastLoginAt)}</td>
                      <td className={TD_CLASS}>
                        <div className="flex flex-wrap gap-1.5">
                          <Button
                            size="sm"
                            variant={user.isActive ? 'ghost' : 'secondary'}
                            disabled={busy === `user:${user.id}`}
                            onClick={() => {
                              if (user.isActive && !window.confirm(`确定停用用户 ${user.email} 吗？停用后其无法登录。`)) return;
                              void updateUser(user, { isActive: !user.isActive }, user.isActive ? '用户已停用' : '用户已启用');
                            }}
                          >
                            启用/停用
                          </Button>
                          <Button size="sm" variant="ghost" disabled={busy === `user:${user.id}`} onClick={() => void updateUser(user, { isPlatformAdmin: !user.isPlatformAdmin }, user.isPlatformAdmin ? '已取消平台管理员' : '已设为平台管理员')}>
                            平台管理员
                          </Button>
                          {!user.emailVerified ? (
                            <Button size="sm" variant="ghost" disabled={busy === `user:${user.id}`} onClick={() => void updateUser(user, { emailVerified: true }, '已标记邮箱为已验证')}>
                              标记已验证
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-card border border-line bg-card">
          {teams.length === 0 ? (
            <AdminEmpty>暂无团队</AdminEmpty>
          ) : (
            <div className="overflow-x-auto">
              <table className={TABLE_CLASS}>
                <thead className={THEAD_CLASS}>
                  <tr>
                    <th className={TH_CLASS}>团队</th>
                    <th className={TH_CLASS}>所有者</th>
                    <th className={TH_CLASS}>规模</th>
                    <th className={TH_CLASS}>当前套餐 / 订阅</th>
                    <th className={TH_CLASS}>调整套餐</th>
                  </tr>
                </thead>
                <tbody>
                  {teams.map((team) => (
                    <tr key={team.id} className="border-t border-line align-top">
                      <td className={TD_CLASS}>
                        <div className="flex items-center gap-1.5 text-[13px] font-medium text-ink">
                          <Users className="h-3.5 w-3.5 text-slate-500" /> {team.name}
                        </div>
                        <div className="mt-0.5 text-[11.5px] text-muted">/{team.slug} · 创建于 {fmt(team.createdAt)}</div>
                      </td>
                      <td className={TD_CLASS}>
                        <div className="text-[12px] text-slate-300">{team.owner?.name || '-'}</div>
                        <div className="text-[11.5px] text-muted">{team.owner?.email || ''}</div>
                      </td>
                      <td className={TD_CLASS + ' text-muted'}>
                        {team.memberCount} 成员 · {team.projectCount} 项目
                      </td>
                      <td className={TD_CLASS}>
                        <Pill tone={team.plan === 'FREE' ? 'muted' : 'blue'}>{team.plan}</Pill>
                        {team.subscription ? (
                          <div className="mt-1 text-[11.5px] text-muted">
                            {SUB_LABELS[team.subscription.status || ''] || team.subscription.status} · {team.subscription.planCode}
                            {team.subscription.currentPeriodEnd ? ` · 至 ${fmt(team.subscription.currentPeriodEnd)}` : ''}
                          </div>
                        ) : (
                          <div className="mt-1 text-[11.5px] text-muted">无订阅记录</div>
                        )}
                      </td>
                      <td className={TD_CLASS}>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <select
                            value={planDraft[team.id] || team.plan}
                            onChange={(e) => setPlanDraft((prev) => ({ ...prev, [team.id]: e.target.value }))}
                            className={SELECT_CLASS + ' h-8 text-[12px]'}
                          >
                            {planCodes.length === 0 ? <option value={team.plan}>{team.plan}</option> : null}
                            {planCodes.map((plan) => (
                              <option key={plan.code} value={plan.code}>
                                {plan.name}（{plan.code}）
                              </option>
                            ))}
                          </select>
                          <Button size="sm" variant="secondary" disabled={busy !== null} onClick={() => void updateTeamPlan(team)}>
                            {busy === `team-plan:${team.id}` ? <Loader2 className="animate-spin" /> : null} 保存
                          </Button>
                          <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => void renameTeam(team)}>
                            <Pencil /> 改名
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
