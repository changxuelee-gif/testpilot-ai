'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { CheckSquare, FileJson, ListChecks, Sparkles, Square, Upload, Wand2 } from 'lucide-react';
import { apiSend, errorMessage } from '@/lib/client';
import { CASE_PRIORITIES, CASE_TYPES } from '@/lib/constants';
import type { CaseStep, GeneratedCase } from '@/lib/ai/types';
import { CaseStepsEditor, emptyStep, STEP_ACTION_LABELS } from './case-steps-editor';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Label, Select, Textarea } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export interface StudioProject {
  id: string;
  name: string;
  key: string;
}

export interface StudioApp {
  id: string;
  projectId: string;
  name: string;
  platform: string;
  baseUrl: string | null;
  openapiSourceUrl: string | null;
  openapiOperations: number;
}

type TabKey = 'ai' | 'manual' | 'import';

const SOURCE_OPTIONS = [
  { value: 'REQUIREMENT', label: '需求文本' },
  { value: 'URL', label: '页面 URL' },
  { value: 'OPENAPI', label: 'OpenAPI 文档' },
  { value: 'EXAMPLE', label: '内置示例' },
] as const;

const TYPE_LABELS: Record<string, string> = {
  FUNCTIONAL: '功能 FUNCTIONAL',
  API: '接口 API',
  UI: 'UI 兼容',
  PERFORMANCE: '性能',
  SECURITY: '安全隐私',
  REGRESSION: '回归',
};

const SAMPLE_REQUIREMENT = `云享商城 Web 端核心购物流程：
1. 用户可浏览商品列表、按关键词搜索商品并进入商品详情页。
2. 支持将商品加入购物车、修改数量、删除购物车商品，金额实时更新。
3. 登录后可提交订单，支持优惠券抵扣，支付成功后订单状态变为「待发货」。
4. 未登录用户点击结算时跳转登录页，登录后回到购物车。
5. 提交订单接口需在 800ms 内返回，返回敏感信息不得包含完整手机号与身份证号。
6. 需兼容 Chrome / Safari / Edge 桌面视口以及移动端视口。`;

const CSV_TEMPLATE = `title,module,priority,type,expectedResult,tags
"登录成功跳转工作台","登录注册",P0,FUNCTIONAL,"跳转至工作台并显示用户昵称","smoke|login"
"错误密码提示清晰","登录注册",P1,FUNCTIONAL,"停留在登录页并提示账号或密码错误","login|negative"
"订单列表接口返回 200","订单",P1,API,"状态码 200 且响应时间小于 800ms","order|api"`;

const JSON_TEMPLATE = JSON.stringify(
  [
    {
      title: '下单成功生成待支付订单',
      module: '订单',
      priority: 'P0',
      type: 'FUNCTIONAL',
      expectedResult: '订单创建成功并进入待支付状态',
      tags: ['smoke', 'order'],
      steps: [
        { action: 'open_page', target: '/cart', input: '', expected: '购物车列表加载完成' },
        { action: 'click', target: '#checkout', input: '', expected: '进入订单确认页' },
        { action: 'submit', target: '#pay', input: '', expected: '订单状态为待支付' },
      ],
    },
  ],
  null,
  2,
);

interface DraftCase extends GeneratedCase {
  key: number;
  selected: boolean;
  tagsText: string;
}

export function CaseStudio({
  projects,
  apps,
  initialProjectId,
  initialApplicationId,
  defaultTab,
}: {
  projects: StudioProject[];
  apps: StudioApp[];
  initialProjectId: string;
  initialApplicationId: string;
  defaultTab: TabKey;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<TabKey>(defaultTab);
  const [projectId, setProjectId] = useState(initialProjectId || projects[0]?.id || '');
  const [applicationId, setApplicationId] = useState(initialApplicationId);
  const visibleApps = useMemo(() => apps.filter((app) => app.projectId === projectId), [apps, projectId]);
  const selectedApp = visibleApps.find((app) => app.id === applicationId);

  // AI 生成
  const [sourceType, setSourceType] = useState<(typeof SOURCE_OPTIONS)[number]['value']>('REQUIREMENT');
  const [content, setContent] = useState('');
  const [useLlm, setUseLlm] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [genMeta, setGenMeta] = useState<{ providerLabel: string; model: string | null; fallbackReason: string | null; summary: string } | null>(null);
  const [drafts, setDrafts] = useState<DraftCase[]>([]);
  const [savingAi, setSavingAi] = useState(false);

  // 手工
  const [manual, setManual] = useState({
    title: '',
    module: '核心流程',
    priority: 'P1',
    type: 'FUNCTIONAL',
    tags: '',
    expectedResult: '',
    steps: [{ ...emptyStep(), action: 'open_page', target: '/' }] as CaseStep[],
  });
  const [savingManual, setSavingManual] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);

  // 导入
  const [importFormat, setImportFormat] = useState<'csv' | 'json'>('csv');
  const [importContent, setImportContent] = useState('');
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{ created: number; skipped: number; errors: Array<{ row: number; title?: string; error: string }> } | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const selectedCount = drafts.filter((item) => item.selected).length;

  async function onGenerate() {
    if (!projectId) {
      setGenError('请先选择所属项目');
      return;
    }
    setGenError(null);
    setGenerating(true);
    try {
      const result = await apiSend<{
        providerLabel: string;
        model: string | null;
        fallbackReason: string | null;
        summary: string;
        cases: GeneratedCase[];
      }>('/api/ai/generate-cases', 'POST', {
        projectId,
        applicationId: applicationId || null,
        sourceType,
        content,
        useLlm,
      });
      setGenMeta({ providerLabel: result.providerLabel, model: result.model, fallbackReason: result.fallbackReason, summary: result.summary });
      setDrafts(
        result.cases.map((item, index) => ({
          ...item,
          key: Date.now() + index,
          selected: true,
          tagsText: item.tags.join(', '),
        })),
      );
      toast.success(`已生成 ${result.cases.length} 条用例草案（${result.providerLabel}）`);
    } catch (error) {
      setGenError(errorMessage(error, 'AI 生成用例失败'));
    } finally {
      setGenerating(false);
    }
  }

  function updateDraft(key: number, patch: Partial<DraftCase>) {
    setDrafts((list) => list.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  }

  function toggleAll(selected: boolean) {
    setDrafts((list) => list.map((item) => ({ ...item, selected })));
  }

  async function onSaveAi() {
    const chosen = drafts.filter((item) => item.selected);
    if (chosen.length === 0) {
      toast.error('请至少勾选 1 条用例');
      return;
    }
    setSavingAi(true);
    try {
      const cases = chosen.map((item) => ({
        title: item.title.trim(),
        module: item.module.trim() || '核心流程',
        priority: item.priority,
        type: item.type,
        source: 'AI',
        steps: item.steps,
        expectedResult: item.expectedResult.trim(),
        tags: item.tagsText.split(/[,，|]/).map((tag) => tag.trim()).filter(Boolean),
        status: 'ACTIVE',
      }));
      const result = await apiSend<{ created: number }>('/api/cases/bulk', 'POST', {
        projectId,
        applicationId: applicationId || null,
        defaultSource: 'AI',
        cases,
      });
      toast.success(`已保存 ${result.created} 条用例到用例库`);
      router.push(`/cases?projectId=${projectId}`);
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error, '保存用例失败'));
    } finally {
      setSavingAi(false);
    }
  }

  async function onSaveManual(event: React.FormEvent) {
    event.preventDefault();
    setManualError(null);
    if (!projectId) {
      setManualError('请先选择所属项目');
      return;
    }
    if (manual.steps.length === 0) {
      setManualError('至少需要 1 个测试步骤');
      return;
    }
    setSavingManual(true);
    try {
      const created = await apiSend<{ id: string }>('/api/cases', 'POST', {
        projectId,
        applicationId: applicationId || null,
        title: manual.title,
        module: manual.module,
        priority: manual.priority,
        type: manual.type,
        source: 'MANUAL',
        steps: manual.steps,
        expectedResult: manual.expectedResult,
        tags: manual.tags.split(/[,，|]/).map((tag) => tag.trim()).filter(Boolean),
        status: 'ACTIVE',
      });
      toast.success('用例已创建');
      router.push(`/cases/${created.id}`);
      router.refresh();
    } catch (error) {
      setManualError(errorMessage(error, '保存用例失败'));
    } finally {
      setSavingManual(false);
    }
  }

  async function onImport(event: React.FormEvent) {
    event.preventDefault();
    setImportError(null);
    setImportResult(null);
    if (!projectId) {
      setImportError('请先选择所属项目');
      return;
    }
    setImporting(true);
    try {
      const result = await apiSend<{ created: number; skipped: number; errors: Array<{ row: number; title?: string; error: string }> }>(
        '/api/cases/import',
        'POST',
        { projectId, applicationId: applicationId || null, format: importFormat, content: importContent },
      );
      setImportResult(result);
      toast.success(`导入完成：成功 ${result.created} 条，跳过 ${result.skipped} 条`);
      router.refresh();
    } catch (error) {
      setImportError(errorMessage(error, '导入失败'));
    } finally {
      setImporting(false);
    }
  }

  const placeholders: Record<string, string> = {
    REQUIREMENT: '粘贴需求文档、用户故事或验收标准，AI 将拆解为结构化测试用例草案…',
    URL: selectedApp?.baseUrl ? `留空则使用应用目标地址：${selectedApp.baseUrl}` : '输入页面 URL，AI 将生成可达性、交互与兼容性相关用例',
    OPENAPI: selectedApp?.openapiSourceUrl
      ? `留空则使用已解析文档：${selectedApp.openapiSourceUrl}；也可直接粘贴 OpenAPI JSON/YAML`
      : '粘贴 OpenAPI JSON / YAML 内容，或填写 OpenAPI 文档 URL',
    EXAMPLE: '留空将根据所选应用平台使用内置示例需求，也可输入自定义需求文本',
  };

  return (
    <div className="space-y-4">
      <div className="console-card flex flex-wrap items-end gap-3 p-3.5">
        <div className="min-w-[150px]">
          <Label htmlFor="studio-project">所属项目</Label>
          <Select
            id="studio-project"
            value={projectId}
            onChange={(event) => {
              setProjectId(event.target.value);
              setApplicationId('');
            }}
          >
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}（{project.key}）
              </option>
            ))}
          </Select>
        </div>
        <div className="min-w-[180px]">
          <Label htmlFor="studio-app">关联应用（可选）</Label>
          <Select id="studio-app" value={applicationId} onChange={(event) => setApplicationId(event.target.value)}>
            <option value="">不关联应用</option>
            {visibleApps.map((app) => (
              <option key={app.id} value={app.id}>
                {app.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="ml-auto flex rounded-control border border-line bg-canvas/60 p-0.5" role="tablist" aria-label="用例创建方式">
          {(
            [
              { key: 'ai', label: 'AI 生成', icon: Sparkles },
              { key: 'manual', label: '手工编写', icon: ListChecks },
              { key: 'import', label: '批量导入', icon: Upload },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={tab === item.key}
              onClick={() => setTab(item.key)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-[6px] px-3 py-1.5 text-[12.5px] font-medium transition-colors',
                tab === item.key ? 'bg-brand/20 text-blue-100' : 'text-muted hover:text-ink',
              )}
            >
              <item.icon className={cn('h-3.5 w-3.5', item.key === 'ai' && 'text-brand-violet')} /> {item.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'ai' ? (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
          <section className="console-card space-y-3 p-4">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-brand-violet/50 bg-brand-violet/15 text-violet-200">
                <Sparkles className="h-4 w-4" />
              </span>
              <div>
                <h2 className="section-title">AI 用例生成</h2>
                <p className="text-[12px] text-muted">规则引擎 + 示例生成；配置 OPENAI_API_KEY 时优先调用兼容接口，失败自动回退并标注来源。</p>
              </div>
            </div>
            <div>
              <Label htmlFor="ai-source">生成来源</Label>
              <Select
                id="ai-source"
                value={sourceType}
                onChange={(event) => setSourceType(event.target.value as (typeof SOURCE_OPTIONS)[number]['value'])}
              >
                {SOURCE_OPTIONS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between">
                <Label htmlFor="ai-content" className="mb-0">
                  输入内容
                </Label>
                {sourceType === 'REQUIREMENT' ? (
                  <button type="button" className="link text-[12px]" onClick={() => setContent(SAMPLE_REQUIREMENT)}>
                    填入示例需求
                  </button>
                ) : null}
              </div>
              <Textarea
                id="ai-content"
                value={content}
                onChange={(event) => setContent(event.target.value)}
                placeholder={placeholders[sourceType]}
                className="min-h-[200px]"
              />
              <p className="mt-1 text-[11.5px] text-slate-500">最多 60000 字。生成结果进入下方审核区，可逐条编辑后再入库。</p>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-muted">
              <input type="checkbox" className="h-3.5 w-3.5 accent-violet-500" checked={useLlm} onChange={(event) => setUseLlm(event.target.checked)} />
              优先调用大模型（未配置密钥或调用失败时回退本地规则生成）
            </label>
            {genError ? (
              <p role="alert" className="rounded-control border border-danger/40 bg-danger/10 px-3 py-2 text-[12.5px] text-red-200">
                {genError}
              </p>
            ) : null}
            <Button variant="ai" onClick={onGenerate} disabled={generating} className="w-full">
              <Wand2 /> {generating ? '正在生成用例草案…' : '生成用例草案'}
            </Button>
          </section>

          <section className="console-card min-h-[280px]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
              <div>
                <h2 className="section-title">审核与编辑草案</h2>
                <p className="mt-0.5 text-[12px] text-muted">勾选要入库的用例；标题、优先级、类型、标签、步骤与预期结果均可编辑。</p>
              </div>
              {drafts.length > 0 ? (
                <div className="flex items-center gap-2">
                  <Button variant="ghost" size="sm" onClick={() => toggleAll(true)}>
                    <CheckSquare /> 全选
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => toggleAll(false)}>
                    <Square /> 取消全选
                  </Button>
                </div>
              ) : null}
            </div>

            {drafts.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                <Sparkles className="mb-3 h-8 w-8 text-brand-violet/70" />
                <h3 className="text-[14px] font-semibold text-ink">还没有生成草案</h3>
                <p className="mt-1.5 max-w-md text-[12.5px] leading-relaxed text-muted">
                  在左侧选择来源（需求文本、URL、OpenAPI 或内置示例）后点击「生成用例草案」，通常可生成 5 条以上结构化用例，包含动作、目标、输入与预期结果。
                </p>
              </div>
            ) : (
              <>
                <div className="space-y-3 p-4">
                  {genMeta ? (
                    <div className="flex flex-wrap items-center gap-2 rounded-control border border-line bg-canvas/60 px-3 py-2 text-[12px]">
                      <Badge variant={genMeta.fallbackReason ? 'amber' : 'violet'}>来源：{genMeta.providerLabel}</Badge>
                      {genMeta.model ? <span className="text-muted">模型：{genMeta.model}</span> : null}
                      <span className="text-muted">{genMeta.summary}</span>
                      {genMeta.fallbackReason ? <span className="w-full text-[11.5px] text-amber-200">回退原因：{genMeta.fallbackReason}</span> : null}
                    </div>
                  ) : null}
                  {drafts.map((draft, index) => (
                    <article
                      key={draft.key}
                      className={cn(
                        'rounded-card border p-3.5 transition-colors',
                        draft.selected ? 'border-brand/40 bg-brand/[0.06]' : 'border-line bg-canvas/40',
                      )}
                    >
                      <div className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          className="mt-1.5 h-4 w-4 shrink-0 accent-blue-500"
                          checked={draft.selected}
                          onChange={(event) => updateDraft(draft.key, { selected: event.target.checked })}
                          aria-label={`选择用例 ${draft.title}`}
                        />
                        <div className="min-w-0 flex-1 space-y-2.5">
                          <div className="grid gap-2.5 sm:grid-cols-[minmax(0,1fr)_130px_140px_140px]">
                            <div>
                              <label htmlFor={`draft-title-${draft.key}`} className="mb-1 block text-[11.5px] text-muted">
                                标题 #{index + 1}
                              </label>
                              <Input
                                id={`draft-title-${draft.key}`}
                                value={draft.title}
                                onChange={(event) => updateDraft(draft.key, { title: event.target.value })}
                              />
                            </div>
                            <div>
                              <label htmlFor={`draft-module-${draft.key}`} className="mb-1 block text-[11.5px] text-muted">
                                模块
                              </label>
                              <Input
                                id={`draft-module-${draft.key}`}
                                value={draft.module}
                                onChange={(event) => updateDraft(draft.key, { module: event.target.value })}
                              />
                            </div>
                            <div>
                              <label htmlFor={`draft-priority-${draft.key}`} className="mb-1 block text-[11.5px] text-muted">
                                优先级
                              </label>
                              <Select
                                id={`draft-priority-${draft.key}`}
                                value={draft.priority}
                                onChange={(event) => updateDraft(draft.key, { priority: event.target.value as GeneratedCase['priority'] })}
                              >
                                {CASE_PRIORITIES.map((item) => (
                                  <option key={item} value={item}>
                                    {item}
                                  </option>
                                ))}
                              </Select>
                            </div>
                            <div>
                              <label htmlFor={`draft-type-${draft.key}`} className="mb-1 block text-[11.5px] text-muted">
                                类型
                              </label>
                              <Select
                                id={`draft-type-${draft.key}`}
                                value={draft.type}
                                onChange={(event) => updateDraft(draft.key, { type: event.target.value as GeneratedCase['type'] })}
                              >
                                {CASE_TYPES.map((item) => (
                                  <option key={item} value={item}>
                                    {TYPE_LABELS[item] || item}
                                  </option>
                                ))}
                              </Select>
                            </div>
                          </div>
                          <div className="grid gap-2.5 sm:grid-cols-[minmax(0,1fr)_200px]">
                            <div>
                              <label htmlFor={`draft-expected-${draft.key}`} className="mb-1 block text-[11.5px] text-muted">
                                预期结果
                              </label>
                              <Input
                                id={`draft-expected-${draft.key}`}
                                value={draft.expectedResult}
                                onChange={(event) => updateDraft(draft.key, { expectedResult: event.target.value })}
                              />
                            </div>
                            <div>
                              <label htmlFor={`draft-tags-${draft.key}`} className="mb-1 block text-[11.5px] text-muted">
                                标签（逗号分隔）
                              </label>
                              <Input
                                id={`draft-tags-${draft.key}`}
                                value={draft.tagsText}
                                onChange={(event) => updateDraft(draft.key, { tagsText: event.target.value })}
                              />
                            </div>
                          </div>
                          <div className="rounded-control border border-line/80 bg-canvas/40 p-2.5">
                            <div className="mb-1.5 text-[11.5px] text-muted">步骤（{draft.steps.length}）</div>
                            <ol className="space-y-1.5">
                              {draft.steps.map((step, stepIndex) => (
                                <li key={stepIndex} className="grid gap-1.5 rounded border border-line/70 bg-card/70 px-2.5 py-2 text-[12px] sm:grid-cols-[96px_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]">
                                  <span className="font-medium text-cyan-300">
                                    {stepIndex + 1}. {STEP_ACTION_LABELS[step.action] || step.action}
                                  </span>
                                  <input
                                    aria-label={`步骤 ${stepIndex + 1} 目标`}
                                    value={step.target}
                                    onChange={(event) => {
                                      const steps = draft.steps.map((item, i) => (i === stepIndex ? { ...item, target: event.target.value } : item));
                                      updateDraft(draft.key, { steps });
                                    }}
                                    className="border-b border-line/70 bg-transparent px-1 py-0.5 text-slate-300 outline-none focus:border-brand"
                                    placeholder="目标"
                                  />
                                  <input
                                    aria-label={`步骤 ${stepIndex + 1} 输入`}
                                    value={step.input}
                                    onChange={(event) => {
                                      const steps = draft.steps.map((item, i) => (i === stepIndex ? { ...item, input: event.target.value } : item));
                                      updateDraft(draft.key, { steps });
                                    }}
                                    className="border-b border-line/70 bg-transparent px-1 py-0.5 text-slate-400 outline-none focus:border-brand"
                                    placeholder="输入"
                                  />
                                  <input
                                    aria-label={`步骤 ${stepIndex + 1} 预期`}
                                    value={step.expected}
                                    onChange={(event) => {
                                      const steps = draft.steps.map((item, i) => (i === stepIndex ? { ...item, expected: event.target.value } : item));
                                      updateDraft(draft.key, { steps });
                                    }}
                                    className="border-b border-line/70 bg-transparent px-1 py-0.5 text-emerald-200/90 outline-none focus:border-brand"
                                    placeholder="预期"
                                  />
                                </li>
                              ))}
                            </ol>
                          </div>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
                <div className="sticky bottom-0 flex items-center justify-between gap-3 border-t border-line bg-sidebar/95 px-4 py-3 backdrop-blur">
                  <span className="text-[12.5px] text-muted">
                    已勾选 <span className="font-semibold text-ink tabular">{selectedCount}</span> / {drafts.length} 条
                  </span>
                  <Button onClick={onSaveAi} disabled={savingAi || selectedCount === 0}>
                    {savingAi ? '保存中…' : `保存已选用例（${selectedCount}）`}
                  </Button>
                </div>
              </>
            )}
          </section>
        </div>
      ) : null}

      {tab === 'manual' ? (
        <form onSubmit={onSaveManual} className="console-card max-w-4xl space-y-4 p-4">
          <div>
            <h2 className="section-title">手工编写用例</h2>
            <p className="mt-0.5 text-[12px] text-muted">每一步包含动作、目标、输入与预期结果；保存后可在用例详情继续编辑。</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label htmlFor="manual-title">用例标题</Label>
              <Input
                id="manual-title"
                required
                minLength={2}
                maxLength={120}
                value={manual.title}
                onChange={(event) => setManual({ ...manual, title: event.target.value })}
                placeholder="例如：登录成功后跳转工作台"
              />
            </div>
            <div>
              <Label htmlFor="manual-module">模块</Label>
              <Input id="manual-module" required value={manual.module} onChange={(event) => setManual({ ...manual, module: event.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="manual-priority">优先级</Label>
                <Select id="manual-priority" value={manual.priority} onChange={(event) => setManual({ ...manual, priority: event.target.value })}>
                  {CASE_PRIORITIES.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="manual-type">用例类型</Label>
                <Select id="manual-type" value={manual.type} onChange={(event) => setManual({ ...manual, type: event.target.value })}>
                  {CASE_TYPES.map((item) => (
                    <option key={item} value={item}>
                      {TYPE_LABELS[item] || item}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <div>
              <Label htmlFor="manual-tags">标签（逗号分隔）</Label>
              <Input id="manual-tags" value={manual.tags} onChange={(event) => setManual({ ...manual, tags: event.target.value })} placeholder="smoke, login" />
            </div>
            <div>
              <Label htmlFor="manual-expected">总体预期结果</Label>
              <Input
                id="manual-expected"
                value={manual.expectedResult}
                onChange={(event) => setManual({ ...manual, expectedResult: event.target.value })}
                placeholder="用例执行完成后的整体预期"
              />
            </div>
          </div>
          <div>
            <div className="mb-2 text-[13px] font-medium text-ink">测试步骤</div>
            <CaseStepsEditor steps={manual.steps} onChange={(steps) => setManual({ ...manual, steps })} />
          </div>
          {manualError ? (
            <p role="alert" className="rounded-control border border-danger/40 bg-danger/10 px-3 py-2 text-[12.5px] text-red-200">
              {manualError}
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => router.back()}>
              取消
            </Button>
            <Button type="submit" disabled={savingManual}>
              {savingManual ? '保存中…' : '保存用例'}
            </Button>
          </div>
        </form>
      ) : null}

      {tab === 'import' ? (
        <form onSubmit={onImport} className="console-card max-w-4xl space-y-4 p-4">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="section-title">批量导入 CSV / JSON</h2>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setImportFormat('csv');
                    setImportContent(CSV_TEMPLATE);
                  }}
                >
                  填入 CSV 模板
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setImportFormat('json');
                    setImportContent(JSON_TEMPLATE);
                  }}
                >
                  <FileJson /> 填入 JSON 模板
                </Button>
              </div>
            </div>
            <p className="mt-0.5 text-[12px] text-muted">
              CSV 表头需包含 title（必填），可选 module / priority / type / expectedResult / tags / steps；tags 用 | 分隔，steps 为 JSON 数组。JSON 支持数组或 {'{"cases":[...]}'}。
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-[160px_minmax(0,1fr)]">
            <div>
              <Label htmlFor="import-format">格式</Label>
              <Select id="import-format" value={importFormat} onChange={(event) => setImportFormat(event.target.value as 'csv' | 'json')}>
                <option value="csv">CSV</option>
                <option value="json">JSON</option>
              </Select>
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="import-content">导入内容</Label>
              <Textarea
                id="import-content"
                value={importContent}
                onChange={(event) => setImportContent(event.target.value)}
                className="min-h-[220px] font-mono text-[12px]"
                placeholder={importFormat === 'csv' ? '粘贴 CSV 内容，或点击上方「填入 CSV 模板」' : '粘贴 JSON 内容，或点击上方「填入 JSON 模板」'}
                required
              />
            </div>
          </div>
          {importError ? (
            <p role="alert" className="rounded-control border border-danger/40 bg-danger/10 px-3 py-2 text-[12.5px] text-red-200">
              {importError}
            </p>
          ) : null}
          {importResult ? (
            <div className="rounded-control border border-emerald-500/30 bg-emerald-500/10 p-3 text-[12.5px] text-emerald-100">
              <div className="font-medium">
                成功导入 {importResult.created} 条，跳过 {importResult.skipped} 条。
                {importResult.created > 0 ? (
                  <a href={`/cases?projectId=${projectId}`} className="ml-2 underline">
                    查看用例列表
                  </a>
                ) : null}
              </div>
              {importResult.errors.length > 0 ? (
                <ul className="mt-2 list-disc space-y-1 pl-5 text-amber-200">
                  {importResult.errors.map((error, index) => (
                    <li key={index}>
                      第 {error.row} 行{error.title ? `「${error.title}」` : ''}：{error.error}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => router.back()}>
              取消
            </Button>
            <Button type="submit" disabled={importing || !importContent.trim()}>
              {importing ? '导入中…' : '开始导入'}
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
