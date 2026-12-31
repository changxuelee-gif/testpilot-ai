import type { Metadata } from 'next';
import Link from 'next/link';
import { AlertTriangle, Cpu, Laptop, MonitorSmartphone, Smartphone, Terminal } from 'lucide-react';
import { prisma } from '@/lib/db/prisma';
import { requirePageAuth } from '@/lib/auth/context';
import { parseJson } from '@/lib/api/http';
import { cn } from '@/lib/utils';
import { formatDateTime } from '@/lib/format';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/states';
import { PageHeader } from '@/components/domain/page-header';
import { PlatformBadge } from '@/components/domain/status-badge';
import { CopyButton } from '@/components/domain/copy-button';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: '设备资源' };

const STATUS_LABELS: Record<string, string> = {
  AVAILABLE: '空闲可用',
  IN_USE: '占用中',
  OFFLINE: '离线',
  MAINTENANCE: '维护中',
};

const KIND_LABELS: Record<string, string> = {
  CLOUD: '云端设备',
  LOCAL: '本地 Agent 设备',
  BROWSER: '浏览器节点',
  API: '接口环境',
};

function isIdle(status: string): boolean {
  return status === 'AVAILABLE' || status === 'IDLE' || status === 'ONLINE';
}

function isBusy(status: string): boolean {
  return status === 'IN_USE' || status === 'BUSY';
}

function statusColor(status: string): string {
  if (isIdle(status)) return 'text-emerald-300';
  if (isBusy(status)) return 'text-amber-300';
  return 'text-slate-400';
}

function statusDot(status: string): string {
  if (isIdle(status)) return 'bg-emerald-400';
  if (isBusy(status)) return 'bg-amber-400';
  return 'bg-slate-500';
}

function PlatformIcon({ platform }: { platform: string }) {
  if (platform === 'APP') return <Smartphone className="h-4 w-4" />;
  if (platform === 'WEB') return <MonitorSmartphone className="h-4 w-4" />;
  if (platform === 'API') return <Cpu className="h-4 w-4" />;
  return <Laptop className="h-4 w-4" />;
}

export default async function DevicesPage() {
  const auth = await requirePageAuth();
  const devices = await prisma.device.findMany({
    where: { teamId: auth.teamId },
    orderBy: [{ status: 'asc' }, { name: 'asc' }],
  });

  const mapped = devices.map((device) => ({
    id: device.id,
    name: device.name,
    platform: device.platform,
    kind: device.kind,
    status: device.status,
    location: device.location,
    osVersion: device.osVersion,
    currentTaskName: device.currentTaskName,
    capabilities: parseJson<string[]>(device.capabilitiesJson, []),
    createdAt: device.createdAt.toISOString(),
  }));
  const busy = mapped.filter((item) => isBusy(item.status)).length;
  const idle = mapped.filter((item) => isIdle(item.status)).length;
  const offline = mapped.filter((item) => !isIdle(item.status) && !isBusy(item.status)).length;
  const cloudCount = mapped.filter((item) => item.kind === 'CLOUD').length;
  const localCount = mapped.filter((item) => item.kind !== 'CLOUD').length;

  const agentCommand = `# 本地 Agent 接入示意（需在具备设备/浏览器的机器上运行）
export TESTPILOT_URL="${'${APP_URL}'}"
export TESTPILOT_TOKEN="<在集成中心获取的项目 Token>"
npx testpilot-agent connect \\
  --url "$TESTPILOT_URL" \\
  --token "$TESTPILOT_TOKEN" \\
  --name "local-mac-agent-01" \\
  --platform APP \\
  --capabilities "android,ios,web"`;

  return (
    <div className="space-y-4">
      <PageHeader
        title="设备资源"
        description="查看团队登记的云端 / 本地执行设备、占用状态与能力标签。当前基础版仅登记资源信息，真实云真机与小程序/快应用运行环境通过适配器预留。"
        actions={
          <Link href="/tasks/new" className={cn(buttonVariants({ size: 'sm' }))}>
            新建测试任务
          </Link>
        }
      />

      <div className="flex items-start gap-2 rounded-card border border-amber-500/30 bg-amber-500/[0.07] px-3.5 py-3 text-[12.5px] leading-relaxed text-amber-100/90">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
        <div>
          <span className="font-medium text-amber-200">执行能力说明：</span>
          当前可直接运行的执行器为 Web（Playwright 或 HTTP 回退）与 API（HTTP 断言检查）；APP / 小程序 / 快应用任务使用明确标注的
          <span className="mx-1 text-amber-200">模拟执行器</span>
          生成演示结果。下方设备为资源登记与演示数据，不代表已接入真实云手机或本地设备，不会产生虚假的真实设备性能数据。
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="console-card p-4">
          <div className="text-[12.5px] text-muted">登记设备总数</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-[26px] font-semibold leading-none tabular-nums text-ink">{mapped.length}</span>
            <span className="text-[12px] text-muted">云端 {cloudCount} · 本地 {localCount}</span>
          </div>
        </div>
        <div className="console-card p-4">
          <div className="text-[12.5px] text-muted">空闲</div>
          <div className="mt-1.5 text-[26px] font-semibold leading-none tabular-nums text-emerald-300">{idle}</div>
        </div>
        <div className="console-card p-4">
          <div className="text-[12.5px] text-muted">占用中</div>
          <div className="mt-1.5 text-[26px] font-semibold leading-none tabular-nums text-amber-300">{busy}</div>
        </div>
        <div className="console-card p-4">
          <div className="text-[12.5px] text-muted">离线 / 维护</div>
          <div className="mt-1.5 text-[26px] font-semibold leading-none tabular-nums text-slate-300">{offline}</div>
        </div>
      </div>

      {mapped.length === 0 ? (
        <EmptyState
          icon={<Cpu className="h-5 w-5" />}
          title="尚未登记设备资源"
          description="创建设置示例项目或管理员登记云端 / 本地设备后，可在此查看设备状态与能力标签。Web 与 API 执行器由服务端直接运行，无需登记设备。"
          actionLabel="前往任务创建"
          actionHref="/tasks/new"
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {mapped.map((device) => (
            <Card key={device.id}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-sidebar text-muted">
                        <PlatformIcon platform={device.platform} />
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-[13.5px] font-semibold text-ink">{device.name}</div>
                        <div className="mt-0.5 text-[11.5px] text-muted">
                          {KIND_LABELS[device.kind] || device.kind}
                          {device.osVersion ? ` · ${device.osVersion}` : ''}
                        </div>
                      </div>
                    </div>
                  </div>
                  <span className={cn('inline-flex shrink-0 items-center gap-1.5 text-[12px]', statusColor(device.status))}>
                    <span className={cn('h-2 w-2 rounded-full', statusDot(device.status))} aria-hidden="true" />
                    {STATUS_LABELS[device.status] || device.status}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <PlatformBadge platform={device.platform} />
                  {device.location ? (
                    <span className="rounded-control border border-line bg-sidebar/60 px-1.5 py-0.5 text-[11.5px] text-muted">{device.location}</span>
                  ) : null}
                </div>

                <div className="mt-3">
                  <div className="text-[11px] text-muted">能力标签</div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {device.capabilities.length ? (
                      device.capabilities.map((capability) => (
                        <span key={capability} className="rounded-full border border-line bg-hover/60 px-2 py-0.5 text-[11px] text-slate-300">
                          {capability}
                        </span>
                      ))
                    ) : (
                      <span className="text-[11.5px] text-muted">未标注能力</span>
                    )}
                  </div>
                </div>

                {device.currentTaskName ? (
                  <div className="mt-3 rounded-control border border-amber-500/25 bg-amber-500/[0.06] px-2.5 py-2 text-[11.5px] text-amber-200">
                    当前占用任务：{device.currentTaskName}
                  </div>
                ) : null}
                <div className="mt-3 text-[11px] text-slate-500">登记时间 {formatDateTime(device.createdAt)}</div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-1.5">
            <Terminal className="h-4 w-4 text-brand-cyan" /> 本地 Agent 接入命令（示意）
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-[12.5px] leading-relaxed text-muted">
            基础版尚未发布本地 Agent 客户端，以下为约定的接入命令示例。接入后本地 Agent 可向平台注册设备能力并领取 APP / 小程序 / 快应用测试任务；
            在生产环境替换为真实设备调度服务前，请勿将其视为已可用的真实设备执行通道。
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[12px] text-muted">示例命令</span>
            <CopyButton text={agentCommand} label="复制接入命令" variant="secondary" size="sm" />
          </div>
          <pre className="max-h-72 overflow-auto rounded-control border border-line bg-canvas p-3 font-mono text-[11.5px] leading-relaxed text-slate-300">
            {agentCommand}
          </pre>
          <div className="grid gap-2 sm:grid-cols-3 text-[11.5px] text-muted">
            <div className="rounded-control border border-line bg-sidebar/60 px-2.5 py-2">1. 从集成中心获取项目 Token（OWNER / ADMIN）</div>
            <div className="rounded-control border border-line bg-sidebar/60 px-2.5 py-2">2. 在目标设备机器运行 Agent 并声明能力标签</div>
            <div className="rounded-control border border-line bg-sidebar/60 px-2.5 py-2">3. 任务调度时将匹配平台与能力（生产中替换为真实适配器）</div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
