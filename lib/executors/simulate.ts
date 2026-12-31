import crypto from 'crypto';
import { PLATFORM_LABELS, TEST_TYPE_LABELS } from '@/lib/constants';
import { makeLog, type CaseExecutionInput, type ExecutionOutput } from '@/lib/executors/types';

function seededNumber(seed: string): number {
  const hash = crypto.createHash('sha256').update(seed).digest('hex').slice(0, 8);
  return parseInt(hash, 16);
}

/**
 * 模拟适配器：为尚未接入真实执行资源的平台（APP / 小程序 / 快应用）生成可演示结果。
 * 所有结果都会标记 simulated=true 与 adapter 说明，前端明确展示"模拟执行"，不会伪装为真实设备数据。
 */
export function runSimulatedCase(input: CaseExecutionInput): ExecutionOutput {
  const seed = `${input.taskId}:${input.testCase.id}:${input.category}:${input.index}`;
  const rand = seededNumber(seed);
  const durationMs = 280 + (rand % 2400);
  const failed = rand % 13 === 0;
  const platformLabel = PLATFORM_LABELS[input.app.platform] || input.app.platform;
  const categoryLabel = TEST_TYPE_LABELS[input.category] || input.category;
  const logs = [
    makeLog(
      'warn',
      `模拟执行：${platformLabel} 真实执行资源尚未接入，当前由模拟适配器生成演示结果（${categoryLabel}）`,
    ),
    makeLog('info', `使用模拟环境「${input.environment}」，浏览器/设备「${input.browser}」，执行策略「${input.executionMode}」`),
    makeLog('info', `用例：${input.testCase.title}`),
    ...input.testCase.steps.slice(0, 5).map((step, index) =>
      makeLog(
        failed && index === Math.min(input.testCase.steps.length - 1, 1) ? 'error' : 'info',
        `步骤 ${index + 1} [${step.action}] ${step.target || '—'} ${failed && index === 1 ? '断言未通过' : '执行完成'}`,
      ),
    ),
  ];

  let metrics: Record<string, unknown>;
  let errorMessage: string | undefined;
  switch (input.category) {
    case 'FUNCTIONAL':
      metrics = {
        simulated: true,
        adapter: `${platformLabel} 模拟适配器`,
        stepsExecuted: input.testCase.steps.length,
        stepsPassed: failed ? Math.max(0, input.testCase.steps.length - 1) : input.testCase.steps.length,
        assertionsPassed: failed ? 2 : 4,
        device: input.browser,
      };
      errorMessage = failed ? '模拟步骤 2 断言未通过：期望进入下一页面，实际停留在当前页面' : undefined;
      break;
    case 'PERFORMANCE':
      metrics = {
        simulated: true,
        adapter: `${platformLabel} 模拟适配器`,
        coldStartMs: 900 + (rand % 1700),
        fps: failed ? 38 : 56 + (rand % 5),
        jankFrames: failed ? 23 : rand % 5,
        crashCount: failed ? 1 : 0,
        anrCount: 0,
        p95ResponseMs: 420 + (rand % 900),
        device: input.browser,
      };
      errorMessage = failed ? '模拟性能采样：冷启动超出 2500ms 基线且出现 1 次卡顿掉帧' : undefined;
      break;
    case 'UI_COMPATIBILITY':
      metrics = {
        simulated: true,
        adapter: `${platformLabel} 模拟适配器`,
        devicesChecked: 3,
        viewports: ['375x812', '390x844', '430x932'],
        layoutIssues: failed ? 1 : 0,
        compatibilityScore: failed ? 68 : 94 + (rand % 6),
      };
      errorMessage = failed ? '模拟 UI 渲染：375px 视口按钮组横向溢出 8px' : undefined;
      break;
    case 'API':
      metrics = {
        simulated: true,
        adapter: `${platformLabel} 模拟适配器`,
        statusCode: failed ? 502 : 200,
        expectedStatus: 200,
        responseTimeMs: 120 + (rand % 600),
        assertionsPassed: failed ? 1 : 3,
        assertionsTotal: 3,
      };
      errorMessage = failed ? '模拟接口断言：期望 HTTP 200，实际 HTTP 502' : undefined;
      break;
    default:
      metrics = {
        simulated: true,
        adapter: `${platformLabel} 模拟适配器`,
        privacyScore: failed ? 62 : 88 + (rand % 12),
        permissionChecks: 4,
        sensitiveFindings: failed ? 1 : 0,
        issues: failed ? ['模拟检查：日志中出现未脱敏手机号'] : [],
      };
      errorMessage = failed ? '模拟隐私检查：日志输出包含未脱敏手机号' : undefined;
  }

  if (failed) {
    logs.push(makeLog('error', errorMessage!));
    logs.push(makeLog('warn', '该失败为模拟适配器生成的演示数据，用于验证缺陷闭环，不代表真实设备缺陷'));
  } else {
    logs.push(makeLog('success', `模拟 ${categoryLabel} 执行完成，结果通过`));
  }
  logs.push(makeLog('info', '提示：接入真实 Appium / 小程序 / 快应用适配器后，本用例将由对应执行器替换模拟结果'));

  return {
    status: failed ? 'FAILED' : 'PASSED',
    durationMs,
    score: failed ? 45 : 100,
    metrics,
    errorMessage,
    logs,
    artifacts: [],
    executor: 'simulated',
    simulated: true,
    executorLabel: `${platformLabel}模拟适配器`,
  };
}
