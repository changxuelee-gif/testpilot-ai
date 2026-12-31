import { describe, expect, it } from 'vitest';
import { summarizeResults, round1, type ScorableResult } from '@/lib/executors/scoring';

function result(partial: Partial<ScorableResult> & { id: string; category: string }): ScorableResult {
  return {
    status: 'PASSED',
    score: 100,
    durationMs: 100,
    metricsJson: '{}',
    errorMessage: null,
    ...partial,
  };
}

describe('质量评分 summarizeResults', () => {
  it('按五类权重计算总分并保留一位小数', () => {
    const summary = summarizeResults([
      result({ id: 'r1', category: 'FUNCTIONAL', score: 100, metricsJson: JSON.stringify({ executor: 'web-playwright' }) }),
      result({ id: 'r2', category: 'PERFORMANCE', score: 90, metricsJson: JSON.stringify({ responseTimeMs: 120 }) }),
      result({ id: 'r3', category: 'UI_COMPATIBILITY', score: 80, metricsJson: JSON.stringify({ simulated: true, executor: 'simulated' }) }),
      result({ id: 'r4', category: 'API', score: 100, metricsJson: JSON.stringify({ executor: 'api-http', responseTimeMs: 200 }) }),
      result({ id: 'r5', category: 'SECURITY_PRIVACY', score: 70, metricsJson: JSON.stringify({ executor: 'api-http' }) }),
    ]);

    // 100*0.3 + 90*0.2 + 80*0.15 + 100*0.2 + 70*0.15 = 30 + 18 + 12 + 20 + 10.5 = 90.5
    expect(summary.score).toBe(90.5);
    expect(summary.passRate).toBe(100);
    expect(summary.total).toBe(5);
    expect(Object.keys(summary.categoryScores)).toHaveLength(5);
    expect(summary.categoryScores.FUNCTIONAL.weight).toBe(0.3);
    expect(summary.categoryScores.API.weight).toBe(0.2);
    expect(summary.gate.passed).toBe(true);
    expect(summary.gate.reasons).toHaveLength(0);
    expect(summary.executors.real).toBe(4);
    expect(summary.executors.simulated).toBe(1);
    expect(summary.executors.apiHttp).toBe(2);
    expect(summary.executors.webPlaywright).toBe(2);
    // 分数保留一位小数
    expect(Number.isInteger(round1(summary.score) * 10)).toBe(true);
  });

  it('统计通过率、跳过与 P95 响应时间', () => {
    const summary = summarizeResults([
      result({ id: 'r1', category: 'API', status: 'PASSED', durationMs: 100, metricsJson: JSON.stringify({ responseTimeMs: 100 }) }),
      result({ id: 'r2', category: 'API', status: 'PASSED', durationMs: 200, metricsJson: JSON.stringify({ responseTimeMs: 200 }) }),
      result({ id: 'r3', category: 'API', status: 'FAILED', score: 0, durationMs: 300, errorMessage: '状态码 500', metricsJson: JSON.stringify({ responseTimeMs: 300 }) }),
      result({ id: 'r4', category: 'API', status: 'SKIPPED', score: 0, metricsJson: '{}' }),
    ]);

    expect(summary.total).toBe(4);
    expect(summary.passed).toBe(2);
    expect(summary.failed).toBe(1);
    expect(summary.skipped).toBe(1);
    expect(summary.passRate).toBe(66.7);
    expect(summary.p95ResponseMs).toBeGreaterThanOrEqual(200);
    expect(summary.p95ResponseMs).toBeLessThanOrEqual(300);
  });

  it('P0 用例失败时门禁阻断，即使总分高于阈值', () => {
    const summary = summarizeResults(
      [
        result({ id: 'r1', category: 'FUNCTIONAL', status: 'FAILED', score: 0, errorMessage: '登录按钮不可点击', testCase: { id: 'c1', title: '核心登录流程', priority: 'P0', type: 'FUNCTIONAL' } }),
        result({ id: 'r2', category: 'FUNCTIONAL', score: 100 }),
        result({ id: 'r3', category: 'FUNCTIONAL', score: 100 }),
        result({ id: 'r4', category: 'API', score: 100 }),
      ],
      60,
    );

    // 功能类均分 (0+100+100)/3 = 66.7 → 加权后仍高于 60
    expect(summary.score).toBeGreaterThan(60);
    expect(summary.criticalFailures).toHaveLength(1);
    expect(summary.criticalFailures[0].resultId).toBe('r1');
    expect(summary.gate.passed).toBe(false);
    expect(summary.gate.reasons.some((reason) => reason.includes('P0'))).toBe(true);
  });

  it('分数低于阈值时门禁阻断', () => {
    const summary = summarizeResults([result({ id: 'r1', category: 'SECURITY_PRIVACY', score: 50 })], 80);
    expect(summary.score).toBe(50);
    expect(summary.gate.passed).toBe(false);
    expect(summary.gate.reasons[0]).toContain('低于门禁阈值 80');
  });

  it('累计崩溃、ANR 与模拟执行器数量', () => {
    const summary = summarizeResults([
      result({
        id: 'r1',
        category: 'PERFORMANCE',
        status: 'FAILED',
        score: 40,
        metricsJson: JSON.stringify({ crashCount: 2, anrCount: 1, coldStartMs: 860, simulated: true }),
      }),
      result({ id: 'r2', category: 'UI_COMPATIBILITY', metricsJson: JSON.stringify({ simulated: true, renderCheckPerformed: false }) }),
    ]);

    expect(summary.crashCount).toBe(2);
    expect(summary.anrCount).toBe(1);
    expect(summary.executors.simulated).toBe(2);
    expect(summary.executors.real).toBe(0);
  });

  it('空结果集返回零分且不崩溃', () => {
    const summary = summarizeResults([]);
    expect(summary.total).toBe(0);
    expect(summary.score).toBe(0);
    expect(summary.passRate).toBe(0);
    expect(summary.p95ResponseMs).toBe(0);
    expect(summary.categoryScores).toEqual({});
  });
});
