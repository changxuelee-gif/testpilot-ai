'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { AppWindow, ArrowLeft, ArrowRight, Check, Clock, ListChecks, Play, Rocket, Sparkles } from 'lucide-react';
import { apiSend, errorMessage } from '@/lib/client';
import {
  BROWSERS,
  ENVIRONMENTS,
  EXECUTION_MODES,
  EXECUTION_MODE_LABELS,
  PLATFORM_LABELS,
  TEST_TYPES,
  TEST_TYPE_DESCRIPTIONS,
  TEST_TYPE_LABELS,
} from '@/lib/constants';
import { formatDateTime } from '@/lib/format';
import { PriorityBadge, SourceBadge, TaskStatusBadge } from './status-badge';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input, Label, Select } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export interface WizardProject {
  id: string;
  name: string;
  key: string;
}

export interface WizardApp {
  id: string;
  projectId: string;
  name: string;
  platform: string;
  baseUrl: string | null;
  allowLocal: boolean;
}

export interface WizardCase {
  id: string;
  projectId: string;
  applicationId: string | null;
  title: string;
  module: string;
  priority: string;
  type: string;
  source: string;
  stepCount: number;
}

const MODE_DESCRIPTIONS: Record<string, string> = {
  AI_AUTONOMOUS: '由 AI 依据用例目标自动决策检查项与断言，适合冒烟与探索性回归。',
  SCRIPT: '严格按已编写步骤执行确定性检查，结果可复现，适合流程稳定的核心链路。',
  HYBRID: '确定性脚本 + AI 辅助判定混合执行，兼顾稳定性与覆盖面，推荐默认使用。',
};

const STEPS = [
  { index: 1, label: '选择应用与用例' },
  { index: 2, label: '测试类型与执行策略' },
  { index: 3, label: '环境确认' },
];

export function TaskWizard({
  projects,
  apps,
  cases,
  initialProjectId,
  initialApplicationId,
  initialCaseIds,
}: {
  projects: WizardProject[];
  apps: WizardApp[];
  cases: WizardCase[];
  initialProjectId: string;
  initialApplicationId: string;
  initialCaseIds: string[];
}) {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [projectId, setProjectId] = useState(initialProjectId || projects[0]?.id || '');
  const [applicationId, setApplicationId] = useState(initialApplicationId);
  const [selectedCases, setSelectedCases] = useState<Set<string>>(new Set(initialCaseIds));
  const [types, setTypes] = useState<Set<string>>(new Set([...TEST_TYPES]));
  const [mode, setMode] = useState('HYBRID');
  const [environment, setEnvironment] = useState(ENVIRONMENTS[0].value);
  const [browser, setBrowser] = useState(ENVIRONMENTS[0].browser);
  const [schedule, setSchedule] = useState('');
  const [name, setName] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const [showAllCases, setShowAllCases] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const projectApps = useMemo(() => apps.filter((app) => app.projectId === projectId), [apps, projectId]);
  const projectCases = useMemo(() => cases.filter((item) => item.projectId === projectId), [cases, projectId]);
  const visibleCases = useMemo(
    () => (showAllCases || !applicationId ? projectCases : projectCases.filter((item) => item.applicationId === applicationId || item.applicationId === null)),
    [projectCases, applicationId, showAllCases],
  );
  const selectedApp = apps.find((app) => app.id === applicationId) || null;
  const selectedTypeList = TEST_TYPES.filter((type) => types.has(type));
  const selectedCaseList = projectCases.filter((item) => selectedCases.has(item.id));
  const realPlatform = selectedApp ? selectedApp.platform === 'WEB' || selectedApp.platform === 'API' : false;

  const autoName = selectedApp
    ? `${selectedApp.name} ${new Intl.DateTimeFormat('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date())} 质量巡检`
    : '新建测试任务';
  const effectiveName = nameTouched ? name : autoName;

  useEffect(() => {
    if (initialApplicationId) return;
    const first = projectApps[0];
    if (first) {
      setApplicationId(first.id);
    }
  }, [projectApps, initialApplicationId]);

  useEffect(() => {
    if (!initialCaseIds.length && applicationId && selectedCases.size === 0) {
      const appCases = projectCases.filter((item) => item.applicationId === applicationId);
      if (appCases.length > 0) setSelectedCases(new Set(appCases.map((item) => item.id)));
    }
    // 仅在应用首次确定时自动勾选其关联用例
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applicationId]);

  // 预估耗时：真实检查约 3.2s，模拟约 1.6s，叠加执行模式系数
  const estimateSeconds = Math.max(
    1,
    Math.round(selectedCaseList.length * selectedTypeList.length * (realPlatform ? 3.2 : 1.6) * (mode === 'SCRIPT' ? 0.8 : mode === 'HYBRID' ? 1 : 1.15)),
  );

  function toggleCase(id: string) {
    setSelectedCases((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleType(type: string) {
    setTypes((prev) => {
      const next = new Set(prev);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return next;
    });
  }

  function validateStep(current: number): string | null {
    if (current === 1) {
      if (!projectId) return '请选择所属项目';
      if (!applicationId) return '请选择被测应用';
      if (selectedCases.size === 0) return '请至少选择一条测试用例（可点击「全选当前应用用例」）';
    }
    if (current === 2) {
      if (!effectiveName.trim() || effectiveName.trim().length < 2) return '任务名称至少 2 个字符';
      if (types.size === 0) return '请至少选择一种测试类型';
      if (selectedApp?.platform === 'API' && !selectedApp.baseUrl) return '所选 API 应用尚未配置目标 URL，请先在应用管理中补充';
    }
    if (current === 3) {
      if (!environment.trim()) return '请选择执行环境';
      if (schedule) {
        const time = new Date(schedule).getTime();
        if (Number.isNaN(time)) return '定时执行时间格式不正确';
        if (time <= Date.now()) return '定时执行时间需晚于当前时间';
      }
    }
    return null;
  }

  function onNext() {
    const message = validateStep(step);
    if (message) {
      setError(message);
      return;
    }
    setError(null);
    setStep((value) => Math.min(3, value + 1));
  }

  function onPrev() {
    setError(null);
    setStep((value) => Math.max(1, value - 1));
  }

  async function onCreate() {
    const message = validateStep(3);
    if (message) {
      setError(message);
      return;
    }
    for (let s = 1; s <= 3; s += 1) {
      const stepError = validateStep(s);
      if (stepError) {
        setError(stepError);
        setStep(s);
        return;
      }
    }
    setError(null);
    setSubmitting(true);
    try {
      const payload = {
        projectId,
        applicationId,
        name: effectiveName.trim(),
        types: selectedTypeList,
        caseIds: Array.from(selectedCases),
        executionMode: mode,
        environment,
        browser,
        scheduledAt: schedule ? new Date(schedule).toISOString() : null,
        startNow: !schedule,
      };
      const created = await apiSend<{ id: string; status: string }>('/api/tasks', 'POST', payload);
      toast.success(created.status === 'DRAFT' ? '已保存定时草稿任务' : '任务已创建并进入执行队列');
      router.push(`/tasks/${created.id}`);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err, '创建任务失败'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-4">
        <ol className="console-card flex flex-wrap items-center gap-1.5 p-2.5" aria-label="创建任务步骤">
          {STEPS.map((item) => {
            const done = step > item.index;
            const active = step === item.index;
            return (
              <li key={item.index} className="flex flex-1 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (item.index <= step) setStep(item.index);
                    else {
                      for (let s = step; s < item.index; s += 1) {
                        const message = validateStep(s);
                        if (message) {
                          setError(message);
                          return;
                        }
                      }
                      setError(null);
                      setStep(item.index);
                    }
                  }}
                  className={cn(
                    'flex min-w-0 flex-1 items-center gap-2 rounded-control border px-2.5 py-2 text-left text-[12.5px] transition-colors',
                    active ? 'border-brand/50 bg-brand/15 text-blue-100' : done ? 'border-emerald-500/30 bg-emerald-500/[0.08] text-emerald-200' : 'border-line bg-canvas/40 text-muted',
                  )}
                >
                  <span
                    className={cn(
                      'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-medium',
                      active ? 'border-brand-cyan bg-brand/30 text-cyan-100' : done ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200' : 'border-line text-muted',
                    )}
                  >
                    {done ? <Check className="h-3 w-3" /> : item.index}
                  </span>
                  <span className="truncate">{item.label}</span>
                </button>
              </li>
            );
          })}
        </ol>

        {step === 1 ? (
          <section className="console-card space-y-4 p-4">
            <div>
              <h2 className="section-title">选择应用与用例</h2>
              <p className="mt-0.5 text-[12px] text-muted">先确定项目与被测应用，再勾选要执行的用例。用例归属项目，可跨应用选择。</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="wizard-project">所属项目</Label>
                <Select
                  id="wizard-project"
                  value={projectId}
                  onChange={(event) => {
                    setProjectId(event.target.value);
                    setApplicationId('');
                    setSelectedCases(new Set());
                  }}
                >
                  {projects.map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.name}（{project.key}）
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="wizard-app">被测应用</Label>
                <Select id="wizard-app" value={applicationId} onChange={(event) => setApplicationId(event.target.value)}>
                  <option value="">请选择应用</option>
                  {projectApps.map((app) => (
                    <option key={app.id} value={app.id}>
                      {app.name} · {PLATFORM_LABELS[app.platform] || app.platform}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            {projectApps.length === 0 ? (
              <div className="rounded-control border border-amber-500/30 bg-amber-500/[0.07] px-3 py-2.5 text-[12.5px] text-amber-100">
                当前项目还没有应用资产。请先前往{' '}
                <Link href={`/apps?projectId=${projectId}`} className="underline">
                  应用管理
                </Link>{' '}
                创建应用或载入示例。
              </div>
            ) : null}

            {selectedApp ? (
              <div className="rounded-control border border-line bg-canvas/50 px-3.5 py-3 text-[12.5px]">
                <div className="flex flex-wrap items-center gap-2">
                  <AppWindow className="h-4 w-4 text-brand-cyan" />
                  <span className="font-medium text-ink">{selectedApp.name}</span>
                  <Badge variant="blue">{PLATFORM_LABELS[selectedApp.platform] || selectedApp.platform}</Badge>
                  <Badge variant={realPlatform ? 'green' : 'amber'}>{realPlatform ? '真实检查适配器' : '模拟执行适配器'}</Badge>
                </div>
                <div className="mt-1 break-all font-mono text-[12px] text-muted">{selectedApp.baseUrl || '未配置目标 URL'}</div>
                {!realPlatform ? (
                  <p className="mt-1.5 text-amber-200/90">该平台未接入真实设备/运行时，任务结果将明确标注「模拟执行」。</p>
                ) : null}
              </div>
            ) : null}

            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-[13px] font-medium text-ink">测试用例</span>
                  <Badge variant="blue">已选 {selectedCases.size} / {projectCases.length}</Badge>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex cursor-pointer items-center gap-1.5 text-[12px] text-muted">
                    <input
                      type="checkbox"
                      className="h-3.5 w-3.5 accent-blue-500"
                      checked={showAllCases}
                      onChange={(event) => setShowAllCases(event.target.checked)}
                    />
                    显示本项目全部用例
                  </label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setSelectedCases(new Set((showAllCases || !applicationId ? projectCases : projectCases.filter((item) => item.applicationId === applicationId)).map((item) => item.id)))
                    }
                  >
                    全选当前列表
                  </Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setSelectedCases(new Set())}>
                    清空
                  </Button>
                </div>
              </div>
              {visibleCases.length === 0 ? (
                <div className="rounded-control border border-dashed border-line px-4 py-5 text-[12.5px] text-muted">
                  当前应用暂无关联用例。勾选「显示本项目全部用例」选择其他用例，或前往{' '}
                  <Link
                    href={`/cases/new?projectId=${projectId}${applicationId ? `&applicationId=${applicationId}` : ''}&mode=ai`}
                    className="link"
                  >
                    新建用例
                  </Link>
                  。
                </div>
              ) : (
                <div className="max-h-[380px] space-y-1.5 overflow-y-auto pr-1">
                  {visibleCases.map((item) => {
                    const checked = selectedCases.has(item.id);
                    return (
                      <label
                        key={item.id}
                        className={cn(
                          'flex cursor-pointer items-start gap-2.5 rounded-control border px-3 py-2.5 transition-colors',
                          checked ? 'border-brand/40 bg-brand/[0.07]' : 'border-line bg-canvas/40 hover:bg-hover/60',
                        )}
                      >
                        <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-blue-500" checked={checked} onChange={() => toggleCase(item.id)} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-medium text-ink">{item.title}</span>
                          <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted">
                            <PriorityBadge priority={item.priority} />
                            <SourceBadge source={item.source} />
                            <span>{item.module}</span>
                            <span>· {item.stepCount} 步</span>
                            {item.applicationId ? null : <span className="text-amber-300/90">· 通用用例</span>}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        ) : null}

        {step === 2 ? (
          <section className="console-card space-y-4 p-4">
            <div>
              <h2 className="section-title">测试类型与执行策略</h2>
              <p className="mt-0.5 text-[12px] text-muted">可同时选择五类测试；每类都会产生结果与日志，并计入质量评分与门禁。</p>
            </div>
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[13px] font-medium text-ink">测试类型</span>
                <span className="text-[12px] text-muted">已选 {selectedTypeList.length} / {TEST_TYPES.length}</span>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {TEST_TYPES.map((type) => {
                  const checked = types.has(type);
                  return (
                    <label
                      key={type}
                      className={cn(
                        'flex cursor-pointer items-start gap-2.5 rounded-control border p-3 transition-colors',
                        checked ? 'border-brand/45 bg-brand/[0.08]' : 'border-line bg-canvas/40 hover:bg-hover/60',
                      )}
                    >
                      <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-blue-500" checked={checked} onChange={() => toggleType(type)} />
                      <span>
                        <span className="block text-[13px] font-medium text-ink">{TEST_TYPE_LABELS[type]}</span>
                        <span className="mt-0.5 block text-[11.5px] leading-relaxed text-muted">{TEST_TYPE_DESCRIPTIONS[type]}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
            <div>
              <span className="mb-2 block text-[13px] font-medium text-ink">执行方式</span>
              <div className="grid gap-2 sm:grid-cols-3">
                {EXECUTION_MODES.map((item) => {
                  const active = mode === item;
                  return (
                    <label
                      key={item}
                      className={cn(
                        'flex cursor-pointer flex-col gap-1 rounded-control border p-3 transition-colors',
                        active ? 'border-cyan-500/50 bg-cyan-500/[0.08]' : 'border-line bg-canvas/40 hover:bg-hover/60',
                      )}
                    >
                      <span className="flex items-center gap-2 text-[13px] font-medium text-ink">
                        <input type="radio" name="execution-mode" className="h-3.5 w-3.5 accent-cyan-400" checked={active} onChange={() => setMode(item)} />
                        {EXECUTION_MODE_LABELS[item]}
                      </span>
                      <span className="text-[11.5px] leading-relaxed text-muted">{MODE_DESCRIPTIONS[item]}</span>
                    </label>
                  );
                })}
              </div>
            </div>
            <div>
              <Label htmlFor="wizard-name">任务名称</Label>
              <Input
                id="wizard-name"
                value={effectiveName}
                onChange={(event) => {
                  setNameTouched(true);
                  setName(event.target.value);
                }}
                maxLength={120}
                placeholder="例如：云享商城 Web 全量质量巡检"
              />
            </div>
            <div className="flex flex-col gap-3 rounded-card border border-brand-violet/45 bg-brand-violet/[0.07] p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-brand-violet/50 bg-brand-violet/15 text-violet-200">
                  <Sparkles className="h-4 w-4" />
                </span>
                <div>
                  <div className="text-[13px] font-medium text-ink">用例覆盖不足？让 AI 按需求/接口文档补全草案</div>
                  <p className="mt-0.5 text-[11.5px] text-muted">在用例工作台生成并审核后，返回此向导即可选择新用例。</p>
                </div>
              </div>
              <Link
                href={`/cases/new?projectId=${projectId}${applicationId ? `&applicationId=${applicationId}` : ''}&mode=ai`}
                className={cn(buttonVariants({ variant: 'ai', size: 'sm' }), 'shrink-0')}
              >
                <Sparkles /> AI 生成用例
              </Link>
            </div>
          </section>
        ) : null}

        {step === 3 ? (
          <section className="console-card space-y-4 p-4">
            <div>
              <h2 className="section-title">环境确认</h2>
              <p className="mt-0.5 text-[12px] text-muted">选择执行环境、浏览器与启动方式。请只对已配置或明确授权的目标发起测试。</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="wizard-env">执行环境</Label>
                <Select
                  id="wizard-env"
                  value={environment}
                  onChange={(event) => {
                    const nextEnv = event.target.value;
                    setEnvironment(nextEnv);
                    const preset = ENVIRONMENTS.find((item) => item.value === nextEnv);
                    if (preset) setBrowser(preset.browser);
                  }}
                >
                  {ENVIRONMENTS.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.value}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="wizard-browser">浏览器 / 运行时</Label>
                <Select id="wizard-browser" value={browser} onChange={(event) => setBrowser(event.target.value)}>
                  {BROWSERS.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <div>
              <span className="mb-2 block text-[13px] font-medium text-ink">启动方式</span>
              <div className="grid gap-2 sm:grid-cols-2">
                <label
                  className={cn(
                    'flex cursor-pointer items-start gap-2.5 rounded-control border p-3 transition-colors',
                    !schedule ? 'border-brand/45 bg-brand/[0.08]' : 'border-line bg-canvas/40 hover:bg-hover/60',
                  )}
                >
                  <input type="radio" name="start-mode" className="mt-0.5 h-4 w-4 accent-blue-500" checked={!schedule} onChange={() => setSchedule('')} />
                  <span>
                    <span className="flex items-center gap-1.5 text-[13px] font-medium text-ink">
                      <Play className="h-3.5 w-3.5 text-emerald-300" /> 立即执行
                    </span>
                    <span className="mt-0.5 block text-[11.5px] text-muted">创建后进入本地模拟队列，实时展示进度与日志。</span>
                  </span>
                </label>
                <label
                  className={cn(
                    'flex cursor-pointer items-start gap-2.5 rounded-control border p-3 transition-colors',
                    schedule ? 'border-brand/45 bg-brand/[0.08]' : 'border-line bg-canvas/40 hover:bg-hover/60',
                  )}
                >
                  <input
                    type="radio"
                    name="start-mode"
                    className="mt-0.5 h-4 w-4 accent-blue-500"
                    checked={Boolean(schedule)}
                    onChange={() => {
                      const future = new Date(Date.now() + 30 * 60 * 1000);
                      const local = new Date(future.getTime() - future.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
                      setSchedule(local);
                    }}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 text-[13px] font-medium text-ink">
                      <Clock className="h-3.5 w-3.5 text-amber-300" /> 定时 / 保存为草稿
                    </span>
                    <span className="mt-0.5 block text-[11.5px] text-muted">保存为定时草稿，可稍后在任务详情手动启动。</span>
                  </span>
                </label>
              </div>
              {schedule ? (
                <div className="mt-2.5 max-w-xs">
                  <Label htmlFor="wizard-schedule">定时执行时间</Label>
                  <Input id="wizard-schedule" type="datetime-local" value={schedule} onChange={(event) => setSchedule(event.target.value)} />
                </div>
              ) : null}
            </div>
            {selectedApp && !realPlatform ? (
              <div className="rounded-control border border-amber-500/30 bg-amber-500/[0.07] px-3 py-2.5 text-[12.5px] leading-relaxed text-amber-100">
                本次执行涉及「{PLATFORM_LABELS[selectedApp.platform]}」平台，该平台当前由模拟适配器生成演示结果，报告中会明确标注「模拟执行」，不会展示真实设备数据。
              </div>
            ) : null}
            {selectedApp?.platform === 'WEB' ? (
              <div className="rounded-control border border-line bg-canvas/50 px-3 py-2.5 text-[12px] leading-relaxed text-muted">
                Web 执行器将使用 Playwright 对目标 URL 执行真实可达性、页面标题、控制台错误与基础性能采集；若本机未安装 Chromium 或浏览器不可用，将回退为 HTTP 探测并在结果中标注来源。
              </div>
            ) : null}
          </section>
        ) : null}

        {error ? (
          <p role="alert" className="rounded-control border border-danger/40 bg-danger/10 px-3 py-2 text-[12.5px] text-red-200">
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="ghost" onClick={onPrev} disabled={step === 1 || submitting}>
            <ArrowLeft /> 上一步
          </Button>
          <div className="flex items-center gap-2">
            <Button variant="secondary" asChild>
              <Link href="/tasks">取消</Link>
            </Button>
            {step < 3 ? (
              <Button onClick={onNext}>
                下一步 <ArrowRight />
              </Button>
            ) : (
              <Button onClick={onCreate} disabled={submitting}>
                {schedule ? <Clock /> : <Rocket />}
                {submitting ? '创建中…' : schedule ? '保存定时草稿' : '创建并开始测试'}
              </Button>
            )}
          </div>
        </div>
      </div>

      <aside className="space-y-3 xl:sticky xl:top-4 xl:self-start">
        <section className="console-card p-4">
          <div className="flex items-center justify-between">
            <h2 className="section-title">配置摘要</h2>
            <TaskStatusBadge status={schedule ? 'DRAFT' : 'QUEUED'} />
          </div>
          <dl className="mt-3 space-y-2.5 text-[12.5px]">
            <div className="flex items-start justify-between gap-3">
              <dt className="shrink-0 text-muted">项目</dt>
              <dd className="text-right text-ink">{projects.find((item) => item.id === projectId)?.name || '—'}</dd>
            </div>
            <div className="flex items-start justify-between gap-3">
              <dt className="shrink-0 text-muted">应用</dt>
              <dd className="text-right text-ink">
                {selectedApp ? selectedApp.name : '—'}
                {selectedApp ? (
                  <span className="mt-0.5 block text-[11px] text-muted">
                    {PLATFORM_LABELS[selectedApp.platform]} · {realPlatform ? '真实检查' : '模拟执行'}
                  </span>
                ) : null}
              </dd>
            </div>
            <div className="flex items-start justify-between gap-3">
              <dt className="flex shrink-0 items-center gap-1 text-muted">
                <ListChecks className="h-3.5 w-3.5" /> 用例
              </dt>
              <dd className="text-right text-ink tabular">{selectedCases.size} 条</dd>
            </div>
            <div className="flex items-start justify-between gap-3">
              <dt className="shrink-0 text-muted">测试类型</dt>
              <dd className="flex max-w-[190px] flex-wrap justify-end gap-1">
                {selectedTypeList.length > 0 ? (
                  selectedTypeList.map((type) => (
                    <span key={type} className="rounded border border-line bg-canvas/60 px-1.5 py-0.5 text-[10.5px] text-slate-300">
                      {TEST_TYPE_LABELS[type]}
                    </span>
                  ))
                ) : (
                  <span className="text-slate-500">未选择</span>
                )}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">执行方式</dt>
              <dd className="text-ink">{EXECUTION_MODE_LABELS[mode]}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">环境 / 浏览器</dt>
              <dd className="text-right text-ink">
                {environment}
                <span className="block text-[11px] text-muted">{browser}</span>
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">启动</dt>
              <dd className="text-right text-ink">{schedule ? formatDateTime(new Date(schedule)) : '立即执行'}</dd>
            </div>
          </dl>
          <div className="mt-3 rounded-control border border-line bg-canvas/60 p-3">
            <div className="flex items-center justify-between text-[12px] text-muted">
              <span>预估耗时</span>
              <span className="font-semibold text-ink tabular">约 {estimateSeconds} 秒</span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-hover" aria-hidden="true">
              <div className="h-full rounded-full bg-gradient-to-r from-brand to-brand-cyan" style={{ width: `${Math.min(100, (estimateSeconds / 90) * 100)}%` }} />
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
              按每用例每类型 {realPlatform ? '3.2' : '1.6'} 秒估算，实际耗时取决于目标响应与浏览器可用性。
            </p>
          </div>
        </section>
        <div className="console-card p-3.5 text-[11.5px] leading-relaxed text-muted">
          安全边界：仅允许 http/https 测试目标，默认阻止本地元数据地址与内网网段扫描；仅对你已配置或明确授权（勾选允许本地）的目标发起请求。
        </div>
      </aside>
    </div>
  );
}
