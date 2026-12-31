import { DEFECT_SEVERITIES, TEST_TYPES, TEST_TYPE_LABELS } from '@/lib/constants';
import { formatDateTime, formatDuration } from '@/lib/format';
import type { ReportDetail } from '@/lib/reports';

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function statusLabel(status: string) {
  return status === 'PASSED' ? '通过' : status === 'FAILED' ? '失败' : '跳过';
}

export function renderReportHtml(detail: ReportDetail, options?: { publicView?: boolean }): string {
  const s = detail.summary;
  const failedResults = detail.results.filter((result) => result.status === 'FAILED');
  const categoryRows = TEST_TYPES.filter((type) => s.categoryScores[type])
    .map((type) => {
      const item = s.categoryScores[type];
      return `<tr>
        <td>${escapeHtml(TEST_TYPE_LABELS[type])}</td>
        <td class="num">${item.score.toFixed(1)}</td>
        <td class="num">${item.passed}/${item.total}</td>
        <td class="num">${item.failed}</td>
        <td><div class="bar"><span style="width:${Math.max(2, Math.min(100, item.score))}%"></span></div></td>
      </tr>`;
    })
    .join('');

  const failureBlocks = failedResults.length
    ? failedResults
        .map((result) => {
          const logs = result.logs
            .slice(-14)
            .map((log) => `[${escapeHtml(log.level.toUpperCase())}] ${escapeHtml(log.message)}`)
            .join('\n');
          const logsFull = result.logs
            .map((log) => `[${escapeHtml(log.level.toUpperCase())}] ${escapeHtml(log.message)}`)
            .join('\n');
          return `<article class="failure">
            <div class="failure-head">
              <strong>${escapeHtml(result.testCase?.title || '未关联用例')}</strong>
              <span class="chip danger">${escapeHtml(TEST_TYPE_LABELS[result.category] || result.category)} · 失败</span>
            </div>
            <p class="muted">${escapeHtml(result.errorMessage || '断言未通过')}</p>
            <div class="grid2">
              <div><h4>指标</h4><pre>${escapeHtml(JSON.stringify(result.metrics, null, 2).slice(0, 1800))}</pre></div>
              <div><h4>执行日志</h4><pre>${logsFull || logs || '无日志'}</pre></div>
            </div>
          </article>`;
        })
        .join('')
    : '<p class="muted">本次执行无失败用例。</p>';

  const trendRows = detail.trend
    .map(
      (point) => `<tr><td>${escapeHtml(formatDateTime(point.date))}</td><td class="num">${point.score.toFixed(1)}</td><td class="num">${point.passRate.toFixed(1)}%</td></tr>`,
    )
    .join('');

  const scoreColor = s.gate.passed ? '#16A34A' : '#DC2626';

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex,nofollow" />
<title>质量报告 · ${escapeHtml(detail.task.name)} · ${escapeHtml(detail.project.name)} - TestPilot AI</title>
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Inter, "PingFang SC", "Microsoft YaHei", sans-serif; color: #0F172A; background: #F1F5F9; font-size: 14px; line-height: 1.6; }
  .page { max-width: 980px; margin: 28px auto; background: #fff; padding: 40px 44px; border-radius: 14px; box-shadow: 0 10px 30px rgba(15,23,42,.08); }
  h1 { font-size: 26px; margin: 0 0 6px; letter-spacing: -0.02em; }
  h2 { font-size: 18px; margin: 34px 0 12px; padding-bottom: 8px; border-bottom: 1px solid #E2E8F0; }
  h3 { font-size: 15px; margin: 0 0 8px; }
  h4 { font-size: 12px; margin: 0 0 6px; color: #64748B; text-transform: uppercase; letter-spacing: .04em; }
  p { margin: 6px 0; }
  .top { display: flex; justify-content: space-between; gap: 24px; align-items: flex-start; border-bottom: 1px solid #E2E8F0; padding-bottom: 20px; }
  .brand { font-weight: 700; font-size: 13px; letter-spacing: .04em; color: #2563EB; text-transform: uppercase; }
  .muted { color: #64748B; }
  .meta { display: flex; flex-wrap: wrap; gap: 8px 18px; font-size: 12.5px; color: #475569; margin-top: 10px; }
  .score-card { text-align: center; min-width: 138px; }
  .score-ring { width: 104px; height: 104px; border-radius: 50%; margin: 0 auto 8px; display: grid; place-items: center; background: conic-gradient(#2563EB 0 ${Math.max(0, Math.min(100, detail.score))}%, #E2E8F0 ${Math.max(0, Math.min(100, detail.score))}% 100%); }
  .score-inner { width: 80px; height: 80px; background: #fff; border-radius: 50%; display: grid; place-items: center; font-size: 25px; font-weight: 700; font-variant-numeric: tabular-nums; }
  .gate { display: inline-block; border-radius: 999px; padding: 2px 10px; font-size: 12px; font-weight: 600; }
  .gate.pass { background: #DCFCE7; color: #166534; }
  .gate.fail { background: #FEE2E2; color: #991B1B; }
  .cards { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-top: 20px; }
  .card { border: 1px solid #E2E8F0; border-radius: 10px; padding: 12px 14px; background: #F8FAFC; }
  .card .value { font-size: 21px; font-weight: 650; font-variant-numeric: tabular-nums; }
  .card .label { font-size: 12px; color: #64748B; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { padding: 8px 8px; border-bottom: 1px solid #E2E8F0; text-align: left; vertical-align: middle; }
  th { color: #64748B; font-weight: 500; font-size: 12px; background: #F8FAFC; }
  .num { font-variant-numeric: tabular-nums; white-space: nowrap; }
  .bar { height: 6px; background: #E2E8F0; border-radius: 99px; overflow: hidden; min-width: 100px; }
  .bar span { display: block; height: 100%; background: #2563EB; border-radius: 99px; }
  .failure { border: 1px solid #FECACA; background: #FFF7F7; border-radius: 10px; padding: 14px 16px; margin-bottom: 12px; break-inside: avoid; }
  .failure-head { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between; }
  .chip { display: inline-block; padding: 1px 8px; border-radius: 999px; font-size: 11.5px; font-weight: 600; }
  .chip.danger { background: #FEE2E2; color: #991B1B; }
  .grid2 { display: grid; grid-template-columns: 1fr 1.2fr; gap: 12px; margin-top: 10px; }
  pre { margin: 0; background: #0F172A; color: #E2E8F0; padding: 10px 12px; border-radius: 8px; font-size: 11.5px; line-height: 1.55; overflow-x: auto; white-space: pre-wrap; word-break: break-word; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; max-height: 230px; }
  footer { margin-top: 30px; padding-top: 14px; border-top: 1px solid #E2E8F0; font-size: 12px; color: #64748B; display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
  @media print {
    body { background: #fff; }
    .page { box-shadow: none; margin: 0; padding: 20px 8px; max-width: none; }
    h2 { break-after: avoid; }
    .failure, .card { break-inside: avoid; }
    .no-print { display: none; }
  }
  @media (max-width: 720px) {
    .page { padding: 22px 18px; margin: 0; border-radius: 0; }
    .top { flex-direction: column; }
    .cards { grid-template-columns: repeat(2, 1fr); }
    .grid2 { grid-template-columns: 1fr; }
  }
</style>
</head>
<body>
<div class="page">
  <div class="top">
    <div>
      <div class="brand">TestPilot AI · 质量报告</div>
      <h1>${escapeHtml(detail.task.name)}</h1>
      <div class="meta">
        <span>项目：${escapeHtml(detail.project.name)}（${escapeHtml(detail.project.key)}）</span>
        <span>应用：${escapeHtml(detail.application?.name || '—')}</span>
        <span>环境：${escapeHtml(detail.task.environment)}</span>
        <span>执行时间：${escapeHtml(formatDateTime(detail.task.startedAt || detail.createdAt))}</span>
        <span>报告生成：${escapeHtml(formatDateTime(detail.createdAt))}</span>
      </div>
    </div>
    <div class="score-card">
      <div class="score-ring"><div class="score-inner">${detail.score.toFixed(1)}</div></div>
      <div>质量总分 / 100</div>
      <span class="gate ${s.gate.passed ? 'pass' : 'fail'}">${s.gate.passed ? '质量门禁通过' : '质量门禁未通过'}</span>
    </div>
  </div>

  <div class="cards">
    <div class="card"><div class="value">${s.passRate.toFixed(1)}%</div><div class="label">用例通过率</div></div>
    <div class="card"><div class="value">${s.passed} / ${s.total}</div><div class="label">通过 / 总结果</div></div>
    <div class="card"><div class="value">${s.failed}</div><div class="label">失败结果（P0 ${s.criticalFailures.length}）</div></div>
    <div class="card"><div class="value">${s.p95ResponseMs ? `${s.p95ResponseMs.toFixed(0)}ms` : '—'}</div><div class="label">P95 响应</div></div>
  </div>

  ${!s.gate.passed ? `<div class="card" style="margin-top:12px;border-color:#FECACA;background:#FFF7F7"><strong style="color:#991B1B">门禁未通过原因：</strong>${s.gate.reasons.map(escapeHtml).join('；') || '质量评分低于阈值'}</div>` : ''}

  <h2>一、测试范围与执行摘要</h2>
  <table>
    <tbody>
      <tr><th style="width:160px">执行方式</th><td>${escapeHtml(detail.task.executionMode)}</td><th style="width:140px">浏览器 / 设备</th><td>${escapeHtml(detail.task.browser)}</td></tr>
      <tr><th>测试类型</th><td>${escapeHtml(detail.task.types.map((type) => TEST_TYPE_LABELS[type] || type).join('、'))}</td><th>执行耗时</th><td>${escapeHtml(formatDuration(detail.task.finishedAt && detail.task.startedAt ? new Date(detail.task.finishedAt).getTime() - new Date(detail.task.startedAt).getTime() : null))}</td></tr>
      <tr><th>崩溃 / ANR</th><td>${s.crashCount} / ${s.anrCount}</td><th>真实检查 / 模拟结果</th><td>${s.executors.real} / ${s.executors.simulated}</td></tr>
    </tbody>
  </table>

  <h2>二、五类测试结果</h2>
  <table>
    <thead><tr><th>测试类型</th><th class="num">评分</th><th class="num">通过/总数</th><th class="num">失败</th><th style="width:32%">得分分布</th></tr></thead>
    <tbody>${categoryRows || '<tr><td colspan="5" class="muted">无分类结果</td></tr>'}</tbody>
  </table>

  ${detail.trend.length ? `<h2>三、质量趋势</h2><table><thead><tr><th>报告时间</th><th class="num">质量分</th><th class="num">通过率</th></tr></thead><tbody>${trendRows}</tbody></table>` : ''}

  <h2>${detail.trend.length ? '四' : '三'}、失败详情</h2>
  ${failureBlocks}

  <h2>${detail.trend.length ? '五' : '四'}、执行说明与限制</h2>
  <p class="muted">Web（Playwright / HTTP 降级）与 API 检查为真实请求；APP、小程序、快应用等未接入真实设备资源的平台，其结果由模拟适配器生成并在指标中明确标注。默认阻止本地、内网与云元数据地址，仅允许用户在应用配置中显式授权的本地示例。缺陷严重级别参考：${DEFECT_SEVERITIES.map((level) => escapeHtml(level)).join(' / ')}。</p>

  <footer>
    <span>TestPilot AI · 多端 AI 质量测试平台 · v0.1.0</span>
    <span>${escapeHtml(options?.publicView ? '只读分享报告，请勿公开传播敏感信息' : '由 TestPilot AI 自动生成，可打印为 PDF')}</span>
  </footer>
</div>
</body>
</html>`;
}
