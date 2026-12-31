'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Loader2, Save, ShieldAlert, Trash2, UserPlus, Users } from 'lucide-react';
import { apiGet, apiSend, errorMessage, type ListResponse } from '@/lib/client';
import { ROLE_LABELS } from '@/lib/constants';
import { formatDate, initials } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input, Label, Select } from '@/components/ui/input';
import { RoleBadge } from '@/components/domain/status-badge';

export interface TeamMemberItem {
  id: string;
  userId: string;
  role: string;
  createdAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    avatarUrl: string | null;
    createdAt: string;
  };
}

const ASSIGNABLE_ROLES = [
  { value: 'ADMIN', label: '管理员', description: '管理团队成员、项目、集成与 Token，可执行全部测试与缺陷操作' },
  { value: 'TESTER', label: '测试负责人', description: '创建应用、用例、任务、报告与缺陷，不能管理成员与 Token' },
  { value: 'VIEWER', label: '只读成员', description: '仅可查看项目数据、报告与缺陷，不能执行任何写操作' },
];

const ROLE_HINTS: Record<string, string> = {
  OWNER: '团队所有者，拥有全部权限，不可被修改角色或移除',
  ADMIN: '管理成员、集成、CI Token 与项目资产',
  TESTER: '创建并执行测试、维护用例与缺陷',
  VIEWER: '只读查看，无任何写权限',
};

export function TeamSettings({
  team,
  initialMembers,
  currentUserId,
  currentRole,
  canManage,
}: {
  team: { id: string; name: string; slug: string; plan: string; ownerId: string; projectCount: number };
  initialMembers: TeamMemberItem[];
  currentUserId: string;
  currentRole: string;
  canManage: boolean;
}) {
  const router = useRouter();
  const [teamName, setTeamName] = useState(team.name);
  const [savingName, setSavingName] = useState(false);
  const [members, setMembers] = useState(initialMembers);
  const [roleBusyId, setRoleBusyId] = useState<string | null>(null);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [invitePassword, setInvitePassword] = useState('');
  const [inviteRole, setInviteRole] = useState('TESTER');
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);

  const [removeTarget, setRemoveTarget] = useState<TeamMemberItem | null>(null);
  const [removing, setRemoving] = useState(false);

  async function refreshMembers() {
    try {
      const payload = await apiGet<ListResponse<TeamMemberItem>>(`/api/teams/${team.id}/members`);
      setMembers(payload.data);
    } catch (error) {
      toast.error(errorMessage(error, '刷新成员列表失败'));
    }
  }

  async function onSaveName() {
    const trimmed = teamName.trim();
    if (trimmed.length < 2) {
      toast.error('团队名称至少 2 个字符');
      return;
    }
    setSavingName(true);
    try {
      await apiSend(`/api/teams/${team.id}`, 'PATCH', { name: trimmed });
      toast.success('团队名称已更新');
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error, '更新团队名称失败'));
    } finally {
      setSavingName(false);
    }
  }

  function openInvite() {
    setInviteEmail('');
    setInviteName('');
    setInvitePassword('');
    setInviteRole('TESTER');
    setInviteError(null);
    setInviteOpen(true);
  }

  async function onInvite() {
    setInviteError(null);
    if (!inviteEmail.trim()) {
      setInviteError('请输入邮箱');
      return;
    }
    setInviting(true);
    try {
      const payload: Record<string, unknown> = { email: inviteEmail.trim(), role: inviteRole };
      if (inviteName.trim()) payload.name = inviteName.trim();
      if (invitePassword) payload.password = invitePassword;
      await apiSend(`/api/teams/${team.id}/members`, 'POST', payload);
      toast.success('成员已添加');
      setInviteOpen(false);
      await refreshMembers();
      router.refresh();
    } catch (error) {
      setInviteError(errorMessage(error, '添加成员失败'));
    } finally {
      setInviting(false);
    }
  }

  async function onChangeRole(member: TeamMemberItem, role: string) {
    if (role === member.role) return;
    setRoleBusyId(member.id);
    try {
      await apiSend(`/api/teams/${team.id}/members/${member.id}`, 'PATCH', { role });
      setMembers((list) => list.map((item) => (item.id === member.id ? { ...item, role } : item)));
      toast.success(`${member.user.name} 的角色已更新为${ROLE_LABELS[role] || role}`);
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error, '修改角色失败'));
    } finally {
      setRoleBusyId(null);
    }
  }

  async function onRemove() {
    if (!removeTarget) return;
    setRemoving(true);
    try {
      await apiSend(`/api/teams/${team.id}/members/${removeTarget.id}`, 'DELETE');
      setMembers((list) => list.filter((item) => item.id !== removeTarget.id));
      toast.success(`已移除成员 ${removeTarget.user.name}`);
      setRemoveTarget(null);
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error, '移除成员失败'));
    } finally {
      setRemoving(false);
    }
  }

  return (
    <div className="space-y-4">
      {!canManage ? (
        <div className="flex items-start gap-2 rounded-card border border-line bg-sidebar/60 px-3.5 py-3 text-[12.5px] leading-relaxed text-muted">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
          当前角色为 <span className="font-medium text-slate-200">{ROLE_LABELS[currentRole] || currentRole}</span>
          ，仅可查看团队成员与角色，无法修改团队信息或成员权限。如需调整，请联系团队所有者或管理员。
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>团队信息</CardTitle>
          <CardDescription>团队是数据隔离的最小租户单元，所有项目、用例、任务、报告与缺陷均归属于当前团队。</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <div>
              <Label htmlFor="team-name">团队名称</Label>
              <Input
                id="team-name"
                value={teamName}
                disabled={!canManage || savingName}
                maxLength={40}
                onChange={(event) => setTeamName(event.target.value)}
                className="mt-1.5"
              />
            </div>
            {canManage ? (
              <Button onClick={onSaveName} disabled={savingName || teamName.trim() === team.name} className="sm:mb-0">
                {savingName ? <Loader2 className="animate-spin" /> : <Save />}
                保存名称
              </Button>
            ) : null}
          </div>
          <dl className="grid gap-2 text-[12.5px] sm:grid-cols-3">
            <div className="rounded-control border border-line bg-sidebar/50 px-3 py-2">
              <dt className="text-[11px] text-muted">团队标识</dt>
              <dd className="mt-0.5 font-mono text-slate-300">{team.slug}</dd>
            </div>
            <div className="rounded-control border border-line bg-sidebar/50 px-3 py-2">
              <dt className="text-[11px] text-muted">成员数量</dt>
              <dd className="mt-0.5 tabular-nums text-slate-300">{members.length} 人</dd>
            </div>
            <div className="rounded-control border border-line bg-sidebar/50 px-3 py-2">
              <dt className="text-[11px] text-muted">项目数量</dt>
              <dd className="mt-0.5 tabular-nums text-slate-300">{team.projectCount} 个</dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-1.5">
              <Users className="h-4 w-4 text-brand-cyan" /> 团队成员
            </CardTitle>
            <CardDescription className="mt-1">所有者不可被修改角色或移除；成员不能修改自己的角色或移除自己。所有操作会记录到审计日志。</CardDescription>
          </div>
          {canManage ? (
            <Button size="sm" variant="ai" onClick={openInvite}>
              <UserPlus /> 邀请成员
            </Button>
          ) : null}
        </CardHeader>
        <CardContent className="p-0">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>成员</th>
                  <th>角色</th>
                  <th>加入时间</th>
                  <th className="text-right">操作</th>
                </tr>
              </thead>
              <tbody>
                {members.map((member) => {
                  const isOwner = member.role === 'OWNER';
                  const isSelf = member.userId === currentUserId;
                  const locked = isOwner || isSelf || !canManage;
                  return (
                    <tr key={member.id}>
                      <td>
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line bg-sidebar text-[11.5px] font-medium text-blue-200">
                            {initials(member.user.name)}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate text-[13px] font-medium text-ink">
                              {member.user.name}
                              {isSelf ? <span className="ml-1.5 text-[11px] text-muted">（我）</span> : null}
                            </div>
                            <div className="truncate text-[11.5px] text-muted">{member.user.email}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="flex flex-wrap items-center gap-2">
                          {locked ? (
                            <RoleBadge role={member.role} />
                          ) : (
                            <>
                              <label htmlFor={`role-${member.id}`} className="sr-only">
                                修改 {member.user.name} 的角色
                              </label>
                              <Select
                                id={`role-${member.id}`}
                                value={member.role}
                                disabled={roleBusyId === member.id}
                                onChange={(event) => onChangeRole(member, event.target.value)}
                                className="h-8 w-[132px] text-[12.5px]"
                              >
                                {ASSIGNABLE_ROLES.map((role) => (
                                  <option key={role.value} value={role.value}>
                                    {role.label}
                                  </option>
                                ))}
                              </Select>
                              {roleBusyId === member.id ? <Loader2 className="h-3.5 w-3.5 animate-spin text-muted" /> : null}
                            </>
                          )}
                          <span className="hidden text-[11px] text-muted lg:inline">{ROLE_HINTS[member.role]}</span>
                        </div>
                      </td>
                      <td className="whitespace-nowrap text-[12px] text-muted">{formatDate(member.createdAt)}</td>
                      <td className="text-right">
                        {!locked ? (
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label={`移除成员 ${member.user.name}`}
                            onClick={() => setRemoveTarget(member)}
                            className="text-muted hover:bg-danger/10 hover:text-red-300"
                          >
                            <Trash2 />
                          </Button>
                        ) : (
                          <span className="text-[11.5px] text-slate-600">{isOwner ? '所有者' : isSelf ? '当前账号' : canManage ? '—' : '只读'}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>角色权限说明</CardTitle>
          <CardDescription>权限在服务端统一校验，前端隐藏入口仅用于提示，不构成安全边界。</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-2 sm:grid-cols-2">
            {['OWNER', 'ADMIN', 'TESTER', 'VIEWER'].map((role) => (
              <div key={role} className="rounded-control border border-line bg-sidebar/50 px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <RoleBadge role={role} />
                  <span className="text-[12.5px] font-medium text-ink">{ROLE_LABELS[role]}</span>
                </div>
                <p className="mt-1 text-[12px] leading-relaxed text-muted">{ROLE_HINTS[role]}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Dialog open={inviteOpen} onOpenChange={(open) => (inviting ? null : setInviteOpen(open))}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>邀请团队成员</DialogTitle>
            <DialogDescription>
              输入成员邮箱与角色。若邮箱尚未注册，将自动创建账号，此时必须填写姓名与初始密码（至少 8 位，包含字母与数字）；已注册用户将直接加入当前团队。
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label htmlFor="invite-email">邮箱</Label>
              <Input
                id="invite-email"
                type="email"
                autoComplete="off"
                value={inviteEmail}
                onChange={(event) => setInviteEmail(event.target.value)}
                placeholder="teammate@example.com"
                className="mt-1.5"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="invite-name">姓名（新用户必填）</Label>
                <Input
                  id="invite-name"
                  value={inviteName}
                  onChange={(event) => setInviteName(event.target.value)}
                  placeholder="如：李测试"
                  className="mt-1.5"
                />
              </div>
              <div>
                <Label htmlFor="invite-password">初始密码（新用户必填）</Label>
                <Input
                  id="invite-password"
                  type="password"
                  autoComplete="new-password"
                  value={invitePassword}
                  onChange={(event) => setInvitePassword(event.target.value)}
                  placeholder="至少 8 位含字母与数字"
                  className="mt-1.5"
                />
              </div>
            </div>
            <div>
              <Label htmlFor="invite-role">角色</Label>
              <Select id="invite-role" value={inviteRole} onChange={(event) => setInviteRole(event.target.value)} className="mt-1.5">
                {ASSIGNABLE_ROLES.map((role) => (
                  <option key={role.value} value={role.value}>
                    {role.label} — {role.description}
                  </option>
                ))}
              </Select>
            </div>
            {inviteError ? (
              <div role="alert" className="rounded-control border border-danger/40 bg-danger/10 px-3 py-2 text-[12.5px] text-red-200">
                {inviteError}
              </div>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setInviteOpen(false)} disabled={inviting}>
              取消
            </Button>
            <Button onClick={onInvite} disabled={inviting}>
              {inviting ? <Loader2 className="animate-spin" /> : <UserPlus />}
              添加成员
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(removeTarget)} onOpenChange={(open) => (removing ? null : setRemoveTarget(open ? removeTarget : null))}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>确认移除成员？</DialogTitle>
            <DialogDescription>
              将把 <span className="font-medium text-ink">{removeTarget?.user.name}</span>（{removeTarget?.user.email}）移出当前团队，该成员将立即失去此团队所有项目与数据的访问权限。此操作会写入审计日志。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRemoveTarget(null)} disabled={removing}>
              取消
            </Button>
            <Button variant="danger" onClick={onRemove} disabled={removing}>
              {removing ? <Loader2 className="animate-spin" /> : <Trash2 />}
              确认移除
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
