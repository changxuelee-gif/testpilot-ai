import { Badge, type BadgeProps } from '@/components/ui/badge';
import {
  CASE_SOURCES,
  DEFECT_SEVERITIES,
  DEFECT_STATUSES,
  DEFECT_STATUS_LABELS,
  PLATFORMS,
  PLATFORM_LABELS,
  PRIORITY_LABELS,
  RESULT_STATUS_LABELS,
  ROLE_LABELS,
  SEVERITY_LABELS,
  TASK_STATUS_LABELS,
  TEST_TYPE_LABELS,
} from '@/lib/constants';

type Variant = NonNullable<BadgeProps['variant']>;

const TASK_STATUS_VARIANT: Record<string, Variant> = {
  DRAFT: 'neutral',
  QUEUED: 'amber',
  RUNNING: 'blue',
  COMPLETED: 'green',
  FAILED: 'red',
  CANCELLED: 'neutral',
};

const RESULT_STATUS_VARIANT: Record<string, Variant> = {
  PASSED: 'green',
  FAILED: 'red',
  SKIPPED: 'neutral',
};

const DEFECT_STATUS_VARIANT: Record<string, Variant> = {
  OPEN: 'red',
  IN_PROGRESS: 'blue',
  RESOLVED: 'green',
  CLOSED: 'neutral',
  REOPENED: 'amber',
};

const SEVERITY_VARIANT: Record<string, Variant> = {
  CRITICAL: 'red',
  HIGH: 'amber',
  MEDIUM: 'blue',
  LOW: 'neutral',
};

const ROLE_VARIANT: Record<string, Variant> = {
  OWNER: 'violet',
  ADMIN: 'blue',
  TESTER: 'cyan',
  VIEWER: 'neutral',
};

const PRIORITY_VARIANT: Record<string, Variant> = {
  P0: 'red',
  P1: 'amber',
  P2: 'neutral',
};

const PLATFORM_VARIANT: Record<string, Variant> = {
  WEB: 'blue',
  APP: 'cyan',
  MINI_PROGRAM: 'green',
  QUICK_APP: 'violet',
  API: 'amber',
};

export function Dot({ tone = 'neutral' }: { tone?: 'neutral' | 'blue' | 'green' | 'amber' | 'red' | 'violet' | 'cyan' }) {
  const toneClass: Record<string, string> = {
    neutral: 'bg-slate-400',
    blue: 'bg-blue-400',
    green: 'bg-emerald-400',
    amber: 'bg-amber-400',
    red: 'bg-red-400',
    violet: 'bg-violet-400',
    cyan: 'bg-cyan-400',
  };
  return <span aria-hidden="true" className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${toneClass[tone]}`} />;
}

function dotTone(variant: Variant | undefined): 'neutral' | 'blue' | 'green' | 'amber' | 'red' | 'violet' | 'cyan' {
  if (!variant || variant === 'neutral' || variant === 'outline') return 'neutral';
  return variant;
}

export function TaskStatusBadge({ status }: { status: string }) {
  const variant = TASK_STATUS_VARIANT[status] || 'neutral';
  return (
    <Badge variant={variant}>
      <Dot tone={dotTone(variant)} />
      {TASK_STATUS_LABELS[status] || status}
    </Badge>
  );
}

export function ResultStatusBadge({ status }: { status: string }) {
  const variant = RESULT_STATUS_VARIANT[status] || 'neutral';
  return (
    <Badge variant={variant}>
      <Dot tone={dotTone(variant)} />
      {RESULT_STATUS_LABELS[status] || status}
    </Badge>
  );
}

export function DefectStatusBadge({ status }: { status: string }) {
  const variant = DEFECT_STATUS_VARIANT[status] || 'neutral';
  return (
    <Badge variant={variant}>
      <Dot tone={dotTone(variant)} />
      {DEFECT_STATUS_LABELS[status] || status}
    </Badge>
  );
}

export function SeverityBadge({ severity }: { severity: string }) {
  return (
    <Badge variant={SEVERITY_VARIANT[severity] || 'neutral'}>
      {SEVERITY_LABELS[severity] || severity}
    </Badge>
  );
}

export function RoleBadge({ role }: { role: string }) {
  return <Badge variant={ROLE_VARIANT[role] || 'neutral'}>{ROLE_LABELS[role] || role}</Badge>;
}

export function PriorityBadge({ priority }: { priority: string }) {
  return <Badge variant={PRIORITY_VARIANT[priority] || 'neutral'}>{PRIORITY_LABELS[priority] || priority}</Badge>;
}

export function PlatformBadge({ platform }: { platform: string }) {
  return <Badge variant={PLATFORM_VARIANT[platform] || 'neutral'}>{PLATFORM_LABELS[platform] || platform}</Badge>;
}

export function TestTypeBadge({ type }: { type: string }) {
  return <Badge variant="outline">{TEST_TYPE_LABELS[type] || type}</Badge>;
}

export function SourceBadge({ source }: { source: string }) {
  if (source === 'AI') return <Badge variant="violet">AI 生成</Badge>;
  return <Badge variant="outline">{CASE_SOURCES[source] || source}</Badge>;
}

export function SimulatedBadge({ simulated }: { simulated: boolean }) {
  return simulated ? (
    <Badge variant="amber" title="该结果由模拟适配器生成，不代表真实设备数据">模拟执行</Badge>
  ) : (
    <Badge variant="cyan" title="通过真实网络请求或浏览器执行">真实执行</Badge>
  );
}

export { PLATFORMS, DEFECT_SEVERITIES, DEFECT_STATUSES };
