// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach } from 'vitest';
import {
  DefectStatusBadge,
  PlatformBadge,
  PriorityBadge,
  ResultStatusBadge,
  RoleBadge,
  SimulatedBadge,
  TaskStatusBadge,
} from '@/components/domain/status-badge';

afterEach(() => cleanup());

describe('状态与平台标签组件', () => {
  it('渲染任务、结果与缺陷状态的中文标签与状态圆点', () => {
    render(
      <div>
        <TaskStatusBadge status="RUNNING" />
        <ResultStatusBadge status="PASSED" />
        <DefectStatusBadge status="OPEN" />
      </div>,
    );
    expect(screen.getByText('运行中')).toBeInTheDocument();
    expect(screen.getByText('通过')).toBeInTheDocument();
    expect(screen.getByText('待处理')).toBeInTheDocument();
  });

  it('渲染平台、优先级、角色与模拟执行标识', () => {
    render(
      <div>
        <PlatformBadge platform="MINI_PROGRAM" />
        <PriorityBadge priority="P0" />
        <RoleBadge role="VIEWER" />
        <SimulatedBadge simulated />
      </div>,
    );
    expect(screen.getByText('小程序')).toBeInTheDocument();
    expect(screen.getByText('P0 紧急')).toBeInTheDocument();
    expect(screen.getByText('只读成员')).toBeInTheDocument();
    expect(screen.getByText('模拟执行')).toBeInTheDocument();
  });
});
