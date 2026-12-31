import { CATEGORY_WEIGHTS, TEST_TYPES, TEST_TYPE_LABELS } from '@/lib/constants';
import { parseJson } from '@/lib/api/http';

export interface ScorableResult {
  id: string;
  category: string;
  status: string;
  score: number;
  durationMs: number;
  metricsJson: string;
  errorMessage: string | null;
  testCase?: { id: string; title: string; priority: string; type: string } | null;
}

export interface CategoryScore {
  score: number;
  total: number;
  passed: number;
  failed: number;
  skipped: number;
  weight: number;
}

export interface GateResult {
  threshold: number;
  passed: boolean;
  reasons: string[];
}

export interface QualitySummary {
  score: number;
  passRate: number;
  total: number;
  passed: number;
  failed: number;
  skipped: number;
  categoryScores: Record<string, CategoryScore>;
  p95ResponseMs: number;
  crashCount: number;
  anrCount: number;
  criticalFailures: Array<{ resultId: string; title: string; category: string; priority: string }>;
  gate: GateResult;
  executors: {
    real: number;
    simulated: number;
    webPlaywright: number;
    webFallback: number;
    apiHttp: number;
  };
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function percentile95(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1);
  return round1(sorted[Math.max(0, index)]);
}

function resultResponseMs(result: ScorableResult, metrics: Record<string, unknown>): number | null {
  const candidates = [metrics.responseTimeMs, metrics.p95ResponseMs, metrics.documentLoadMs, metrics.coldStartMs];
  for (const candidate of candidates) {
    if (typeof candidate === 'number' && Number.isFinite(candidate) && candidate >= 0) return candidate;
  }
  return result.durationMs || null;
}

export function summarizeResults(results: ScorableResult[], threshold = 80): QualitySummary {
  const total = results.length;
  let passed = 0;
  let failed = 0;
  let skipped = 0;
  let weightedSum = 0;
  let weightTotal = 0;
  const categoryScores: Record<string, CategoryScore> = {};
  const responseTimes: number[] = [];
  let crashCount = 0;
  let anrCount = 0;
  const criticalFailures: QualitySummary['criticalFailures'] = [];
  const executors: QualitySummary['executors'] = {
    real: 0,
    simulated: 0,
    webPlaywright: 0,
    webFallback: 0,
    apiHttp: 0,
  };

  for (const category of TEST_TYPES) {
    const items = results.filter((result) => result.category === category);
    if (!items.length) continue;
    const catPassed = items.filter((item) => item.status === 'PASSED').length;
    const catFailed = items.filter((item) => item.status === 'FAILED').length;
    const catSkipped = items.filter((item) => item.status === 'SKIPPED').length;
    const catScore = round1(items.reduce((sum, item) => sum + (Number.isFinite(item.score) ? item.score : 0), 0) / items.length);
    const weight = CATEGORY_WEIGHTS[category] ?? 0.1;
    categoryScores[category] = {
      score: catScore,
      total: items.length,
      passed: catPassed,
      failed: catFailed,
      skipped: catSkipped,
      weight,
    };
    weightedSum += catScore * weight;
    weightTotal += weight;
  }

  for (const result of results) {
    const metrics = parseJson<Record<string, unknown>>(result.metricsJson, {});
    if (result.status === 'PASSED') passed += 1;
    else if (result.status === 'FAILED') failed += 1;
    else skipped += 1;

    const responseMs = resultResponseMs(result, metrics);
    if (typeof responseMs === 'number' && responseMs > 0) responseTimes.push(responseMs);

    if (typeof metrics.crashCount === 'number') crashCount += metrics.crashCount;
    if (typeof metrics.anrCount === 'number') anrCount += metrics.anrCount;

    if (result.status === 'FAILED') {
      const priority = result.testCase?.priority || 'P1';
      if (priority === 'P0') {
        criticalFailures.push({
          resultId: result.id,
          title: result.testCase?.title || '未关联用例',
          category: result.category,
          priority,
        });
      }
    }

    if (metrics.simulated === true) {
      executors.simulated += 1;
    } else {
      executors.real += 1;
      if (metrics.executor === 'api-http') executors.apiHttp += 1;
      else if (metrics.executor === 'web-http-fallback' || metrics.renderCheckPerformed === false) executors.webFallback += 1;
      else executors.webPlaywright += 1;
    }
  }

  const score = weightTotal > 0 ? round1(weightedSum / weightTotal) : 0;
  const executed = passed + failed;
  const passRate = executed > 0 ? round1((passed / executed) * 100) : 0;
  const reasons: string[] = [];
  if (score < threshold) reasons.push(`质量总分 ${score.toFixed(1)} 低于门禁阈值 ${threshold}`);
  if (criticalFailures.length > 0) reasons.push(`${criticalFailures.length} 条 P0 用例失败，阻断发布`);

  return {
    score,
    passRate,
    total,
    passed,
    failed,
    skipped,
    categoryScores,
    p95ResponseMs: percentile95(responseTimes),
    crashCount,
    anrCount,
    criticalFailures,
    gate: {
      threshold,
      passed: reasons.length === 0,
      reasons,
    },
    executors,
  };
}

export function categorySummaryText(summary: QualitySummary): string {
  return TEST_TYPES.filter((type) => summary.categoryScores[type])
    .map((type) => `${TEST_TYPE_LABELS[type]} ${summary.categoryScores[type].score.toFixed(1)} 分`)
    .join('，');
}
