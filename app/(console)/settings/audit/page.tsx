import type { Metadata } from 'next';
import Link from 'next/link';
import { ScrollText, Search } from 'lucide-react';
import { prisma } from '@/lib/db/prisma';
import { requirePageAuth } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/rbac';
import { parseJson } from '@/lib/api/http';
import { formatDateTime } from '@/lib/format';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label, Select } from '@/components/ui/input';
import { AccessDenied, EmptyState } from '@/components/ui/states';
import { PageHeader, Pagination } from '@/components/domain/page-header';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: '审计日志' };

const PAGE_SIZE = 25;

const ACTION_LABELS: Record<string, string> = {
  'auth.login': '登录',
  'auth.login_failed': '登录失败',
  'auth.logout': '退出登录',
  'auth.register': '注册账号',
  'team.updated': '更新团队',
  'member.invited': '邀请成员',
  'member.role_changed': '修改成员角色',
  'member.removed': '移除成员',
  'project.created': '创建项目',
  'project.updated': '更新项目',
  'project.deleted': '删除项目',
  'token.rotated': '轮换 CI Token',
  'application.created': '创建应用',
  'application.updated': '更新应用',
  'case.created': '创建用例',
  'case.updated': '更新用例',
  'task.created': '创建任务',
  'task.started': '启动任务',
  'task.cancelled': '取消任务',
  'task.completed': '任务完成',
  'task.failed': '任务失败',
  'defect.created': '创建缺陷',
  'defect.updated': '更新缺陷',
  'defect.synced': '同步缺陷',
  'integration.created': '创建集成',
  'integration.updated': '更新集成',
  'integration.tested': '测试集成',
  'user.profile_updated': '更新个人资料',
  'user.password_changed': '修改密码',
};

function actionLabel(action: string): string {
  return ACTION_LABELS[action] || action;
}

function actionTone(action: string): string {
  if (action.includes('failed') || action.includes('removed') || action.includes('deleted')) return 'border-danger/40 bg-danger/10 text-red-300';
  if (action.includes('created') || action.includes('completed')) return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300';
  if (action.includes('token') || action.includes('role')) return 'border-violet-500/30 bg-violet-500/10 text-violet-300';
  return 'border-line bg-sidebar/70 text-slate-300';
}

export default async function AuditLogPage({
  searchParams,
}: {
  searchParams: Record<string, string | string[] | undefined>;
}) {
  const auth = await requirePageAuth();
  if (!hasPermission(auth.role, 'audit.read')) {
    return <AccessDenied message="审计日志仅团队所有者（OWNER）与管理员（ADMIN）可查看，当前角色无权访问。" />;
  }

  const rawPage = Array.isArray(searchParams.page) ? searchParams.page[0] : searchParams.page;
  const page = Math.max(1, Number(rawPage || 1) || 1);
  const action = (Array.isArray(searchParams.action) ? searchParams.action[0] : searchParams.action) || '';
  const q = ((Array.isArray(searchParams.q) ? searchParams.q[0] : searchParams.q) || '').trim();

  const where = {
    teamId: auth.teamId,
    ...(action ? { action: { startsWith: action } } : {}),
    ...(q
      ? {
          OR: [
            { action: { contains: q } },
            { target: { contains: q } },
            { metadataJson: { contains: q } },
          ],
        }
      : {}),
  };

  const [logs, total, distinctActions] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { actor: { select: { id: true, name: true, email: true } } },
    }),
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where: { teamId: auth.teamId },
      distinct: ['action'],
      select: { action: true },
      orderBy: { action: 'asc' },
      take: 200,
    }),
  ]);

  const prefixes = Array.from(new Set(distinctActions.map((item) => item.action.split('.')[0]))).sort();
  const filtered = Boolean(action || q);

  return (
    <div className="space-y-4">
      <PageHeader
        title="审计日志"
        description="记录团队内的登录、成员变更、项目与资产修改、Token 轮换、缺陷与集成操作。日志按团队隔离，包含操作者、动作、目标与元数据。"
        meta={
          <span className="text-[12px] text-muted">
            当前团队：{auth.team.name} · 共 {total} 条记录
          </span>
        }
      />

      <Card>
        <CardContent className="p-4">
          <form method="GET" className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_200px_auto] sm:items-end" role="search" aria-label="筛选审计日志">
            <div>
              <Label htmlFor="audit-q">关键字</Label>
              <Input
                id="audit-q"
                name="q"
                defaultValue={q}
                placeholder="搜索动作、目标（如 project:xxx）或元数据内容"
                className="mt-1.5"
              />
            </div>
            <div>
              <Label htmlFor="audit-action">动作分类</Label>
              <Select id="audit-action" name="action" defaultValue={action} className="mt-1.5">
                <option value="">全部动作</option>
                {prefixes.map((prefix) => (
                  <option key={prefix} value={prefix}>
                    {prefix}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <button type="submit" className={buttonVariants({ size: 'sm' })}>
                <Search className="h-3.5 w-3.5" /> 筛选
              </button>
              {filtered ? (
                <Link href="/settings/audit" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
                  重置
                </Link>
              ) : null}
            </div>
          </form>
        </CardContent>
      </Card>

      {logs.length === 0 ? (
        <EmptyState
          icon={<ScrollText className="h-5 w-5" />}
          title={filtered ? '没有符合条件的审计记录' : '暂无审计日志'}
          description={
            filtered
              ? '尝试更换关键字或动作分类，或重置筛选条件查看全部记录。'
              : '当团队成员登录、创建项目、修改用例、执行任务、提交缺陷或调整集成后，操作记录会自动出现在这里。'
          }
          actionLabel={filtered ? '重置筛选' : '查看团队与成员'}
          actionHref={filtered ? '/settings/audit' : '/settings/team'}
        />
      ) : (
        <Card className="overflow-hidden">
          <CardHeader className="border-b border-line px-4 py-3">
            <CardTitle className="flex items-center gap-1.5 text-[14px]">
              <ScrollText className="h-4 w-4 text-brand-cyan" /> 操作记录
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>时间</th>
                    <th>操作者</th>
                    <th>动作</th>
                    <th>目标</th>
                    <th>元数据</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => {
                    const metadata = parseJson<Record<string, unknown>>(log.metadataJson, {});
                    const metaText = JSON.stringify(metadata, null, 2);
                    const compactMeta = JSON.stringify(metadata);
                    return (
                      <tr key={log.id}>
                        <td className="whitespace-nowrap text-[12px] text-muted">{formatDateTime(log.createdAt)}</td>
                        <td>
                          {log.actor ? (
                            <div className="min-w-0">
                              <div className="truncate text-[12.5px] font-medium text-ink">{log.actor.name}</div>
                              <div className="truncate text-[11.5px] text-muted">{log.actor.email}</div>
                            </div>
                          ) : (
                            <span className="text-[12px] text-slate-500">系统 / 已删除用户</span>
                          )}
                        </td>
                        <td>
                          <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[11.5px] ${actionTone(log.action)}`}>
                            {actionLabel(log.action)}
                          </span>
                          <div className="mt-0.5 font-mono text-[11px] text-slate-500">{log.action}</div>
                        </td>
                        <td className="max-w-[200px] truncate font-mono text-[11.5px] text-slate-300" title={log.target}>
                          {log.target}
                        </td>
                        <td className="max-w-[320px]">
                          {compactMeta !== '{}' ? (
                            <details className="group">
                              <summary className="cursor-pointer list-none text-[11.5px] text-blue-300 underline-offset-2 hover:underline">
                                展开查看
                              </summary>
                              <pre className="mt-1.5 max-h-56 overflow-auto rounded-control border border-line bg-canvas p-2 font-mono text-[11px] leading-relaxed text-slate-300">
                                {metaText}
                              </pre>
                            </details>
                          ) : (
                            <span className="text-[11.5px] text-slate-600">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination page={page} pageSize={PAGE_SIZE} total={total} basePath="/settings/audit" searchParams={searchParams} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
