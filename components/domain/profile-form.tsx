'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Bell, KeyRound, Loader2, Save, UserRound } from 'lucide-react';
import { apiSend, errorMessage } from '@/lib/client';
import { NOTIFICATION_EVENTS, NOTIFICATION_EVENT_LABELS } from '@/lib/constants';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';

export function ProfileForm({
  initialName,
  email,
  initialNotifyEmail,
  initialNotifyEvents,
}: {
  initialName: string;
  email: string;
  initialNotifyEmail: boolean;
  initialNotifyEvents: string[];
}) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [notifyEmail, setNotifyEmail] = useState(initialNotifyEmail);
  const [events, setEvents] = useState<string[]>(
    initialNotifyEvents.filter((item) => (NOTIFICATION_EVENTS as readonly string[]).includes(item)),
  );
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [savingPassword, setSavingPassword] = useState(false);

  function toggleEvent(eventKey: string) {
    setEvents((list) => (list.includes(eventKey) ? list.filter((item) => item !== eventKey) : [...list, eventKey]));
  }

  async function onSaveProfile() {
    if (name.trim().length < 2) {
      toast.error('姓名至少 2 个字符');
      return;
    }
    setSavingProfile(true);
    try {
      await apiSend('/api/auth/profile', 'PATCH', {
        name: name.trim(),
        notifyEmail,
        notifyEvents: events,
      });
      toast.success('个人资料与通知偏好已保存');
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error, '保存失败，请稍后重试'));
    } finally {
      setSavingProfile(false);
    }
  }

  async function onChangePassword() {
    setPasswordError(null);
    if (!currentPassword) {
      setPasswordError('请输入当前密码');
      return;
    }
    if (!newPassword || newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      setPasswordError('新密码至少 8 位，且需同时包含字母与数字');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('两次输入的新密码不一致');
      return;
    }
    setSavingPassword(true);
    try {
      await apiSend('/api/auth/profile', 'PATCH', { currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('密码已更新，下次登录请使用新密码');
    } catch (error) {
      setPasswordError(errorMessage(error, '修改密码失败'));
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-1.5">
            <UserRound className="h-4 w-4 text-brand-cyan" /> 基本资料
          </CardTitle>
          <CardDescription>姓名会显示在评论、缺陷指派、任务创建人与审计日志中。</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div>
            <Label htmlFor="profile-email">登录邮箱</Label>
            <Input id="profile-email" value={email} disabled readOnly className="mt-1.5 opacity-70" />
            <p className="mt-1 text-[11.5px] text-muted">基础版支持使用邮箱与密码登录，登录邮箱暂不支持修改。</p>
          </div>
          <div>
            <Label htmlFor="profile-name">姓名</Label>
            <Input id="profile-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={40} className="mt-1.5" />
          </div>
          <div className="flex items-center justify-between gap-3 rounded-control border border-line bg-sidebar/50 px-3 py-2.5">
            <div>
              <div className="flex items-center gap-1.5 text-[13px] font-medium text-ink">
                <Bell className="h-3.5 w-3.5 text-muted" /> 邮件通知
              </div>
              <p className="mt-0.5 text-[11.5px] text-muted">开启后，任务完成、缺陷指派等事件会通过已配置的邮件通道发送到 {email}。</p>
            </div>
            <input
              id="notify-email"
              type="checkbox"
              checked={notifyEmail}
              onChange={(event) => setNotifyEmail(event.target.checked)}
              className="h-4 w-4 shrink-0 accent-[#3B82F6]"
              aria-label="开启邮件通知"
            />
          </div>
          <fieldset>
            <legend className="console-label">接收通知的事件</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {NOTIFICATION_EVENTS.map((eventKey) => {
                const checked = events.includes(eventKey);
                return (
                  <label
                    key={eventKey}
                    htmlFor={`event-${eventKey}`}
                    className="flex cursor-pointer items-center gap-2 rounded-control border border-line bg-sidebar/50 px-2.5 py-2 text-[12.5px] text-slate-300 transition-colors hover:bg-hover"
                  >
                    <input
                      id={`event-${eventKey}`}
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleEvent(eventKey)}
                      className="h-3.5 w-3.5 accent-[#3B82F6]"
                    />
                    {NOTIFICATION_EVENT_LABELS[eventKey] || eventKey}
                  </label>
                );
              })}
            </div>
            <p className="mt-1.5 text-[11.5px] text-muted">通知事件与集成中心配置的机器人 / Webhook 共同决定实际推送范围。</p>
          </fieldset>
          <div className="flex justify-end pt-1">
            <Button onClick={onSaveProfile} disabled={savingProfile}>
              {savingProfile ? <Loader2 className="animate-spin" /> : <Save />}
              保存资料与偏好
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-1.5">
            <KeyRound className="h-4 w-4 text-brand-cyan" /> 修改密码
          </CardTitle>
          <CardDescription>修改后请使用新密码重新登录。密码至少 8 位，需同时包含字母与数字。</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div>
            <Label htmlFor="current-password">当前密码</Label>
            <Input
              id="current-password"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              className="mt-1.5"
            />
          </div>
          <div>
            <Label htmlFor="new-password">新密码</Label>
            <Input
              id="new-password"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              placeholder="至少 8 位，包含字母与数字"
              className="mt-1.5"
            />
          </div>
          <div>
            <Label htmlFor="confirm-password">确认新密码</Label>
            <Input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              className="mt-1.5"
            />
          </div>
          {passwordError ? (
            <div role="alert" className="rounded-control border border-danger/40 bg-danger/10 px-3 py-2 text-[12.5px] text-red-200">
              {passwordError}
            </div>
          ) : null}
          <div className="flex justify-end pt-1">
            <Button variant="secondary" onClick={onChangePassword} disabled={savingPassword}>
              {savingPassword ? <Loader2 className="animate-spin" /> : <KeyRound />}
              更新密码
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
