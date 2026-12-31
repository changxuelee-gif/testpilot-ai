'use client';

import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { CASE_STEP_ACTIONS, type CaseStep } from '@/lib/ai/types';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';

export const STEP_ACTION_LABELS: Record<string, string> = {
  open_page: '打开页面',
  click: '点击',
  input: '输入',
  select: '选择',
  submit: '提交',
  wait: '等待',
  assert: '断言',
  api_request: '接口请求',
  web_visit: 'Web 页面检查',
  manual: '手工步骤',
};

export function emptyStep(): CaseStep {
  return { action: 'manual', target: '', input: '', expected: '' };
}

export function CaseStepsEditor({
  steps,
  onChange,
  disabled,
}: {
  steps: CaseStep[];
  onChange: (steps: CaseStep[]) => void;
  disabled?: boolean;
}) {
  function update(index: number, patch: Partial<CaseStep>) {
    onChange(steps.map((step, i) => (i === index ? { ...step, ...patch } : step)));
  }

  function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= steps.length) return;
    const next = steps.slice();
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  }

  function remove(index: number) {
    onChange(steps.filter((_, i) => i !== index));
  }

  return (
    <div className="space-y-2.5">
      {steps.length === 0 ? (
        <p className="rounded-control border border-dashed border-line px-3 py-3 text-[12.5px] text-muted">还没有步骤，点击下方「添加步骤」。</p>
      ) : null}
      {steps.map((step, index) => (
        <div key={index} className="rounded-control border border-line bg-canvas/50 p-3">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-muted">
              步骤 {index + 1}
              <span className="ml-2 font-normal text-slate-500">动作 / 目标 / 输入 / 预期结果</span>
            </span>
            {!disabled ? (
              <div className="flex items-center gap-0.5">
                <Button variant="ghost" size="icon-sm" aria-label={`上移步骤 ${index + 1}`} onClick={() => move(index, -1)} disabled={index === 0}>
                  <ArrowUp />
                </Button>
                <Button variant="ghost" size="icon-sm" aria-label={`下移步骤 ${index + 1}`} onClick={() => move(index, 1)} disabled={index === steps.length - 1}>
                  <ArrowDown />
                </Button>
                <Button variant="ghost" size="icon-sm" aria-label={`删除步骤 ${index + 1}`} onClick={() => remove(index)}>
                  <Trash2 />
                </Button>
              </div>
            ) : null}
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor={`step-action-${index}`} className="mb-1 block text-[11.5px] text-muted">
                动作
              </label>
              <Select
                id={`step-action-${index}`}
                value={step.action}
                onChange={(event) => update(index, { action: event.target.value })}
                disabled={disabled}
              >
                {CASE_STEP_ACTIONS.map((action) => (
                  <option key={action} value={action}>
                    {STEP_ACTION_LABELS[action] || action}
                  </option>
                ))}
                {!CASE_STEP_ACTIONS.includes(step.action as (typeof CASE_STEP_ACTIONS)[number]) ? (
                  <option value={step.action}>{step.action}</option>
                ) : null}
              </Select>
            </div>
            <div>
              <label htmlFor={`step-target-${index}`} className="mb-1 block text-[11.5px] text-muted">
                目标（URL / 选择器 / 字段）
              </label>
              <Input
                id={`step-target-${index}`}
                value={step.target}
                onChange={(event) => update(index, { target: event.target.value })}
                placeholder="/login 或 #submit"
                disabled={disabled}
              />
            </div>
            <div>
              <label htmlFor={`step-input-${index}`} className="mb-1 block text-[11.5px] text-muted">
                输入（数据 / JSON 请求体）
              </label>
              <Input
                id={`step-input-${index}`}
                value={step.input}
                onChange={(event) => update(index, { input: event.target.value })}
                placeholder='如 {"email":"..."}'
                disabled={disabled}
              />
            </div>
            <div>
              <label htmlFor={`step-expected-${index}`} className="mb-1 block text-[11.5px] text-muted">
                预期结果
              </label>
              <Input
                id={`step-expected-${index}`}
                value={step.expected}
                onChange={(event) => update(index, { expected: event.target.value })}
                placeholder="页面跳转 / 返回 200"
                disabled={disabled}
              />
            </div>
          </div>
        </div>
      ))}
      {!disabled ? (
        <Button variant="secondary" size="sm" onClick={() => onChange([...steps, emptyStep()])} disabled={steps.length >= 30}>
          <Plus /> 添加步骤
        </Button>
      ) : null}
    </div>
  );
}
