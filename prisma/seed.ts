import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../lib/auth/password';
import { encryptJson, generateShareToken, tokenPrefix } from '../lib/security/crypto';
import { summarizeResults, type ScorableResult } from '../lib/executors/scoring';
import { loadExampleBundle } from '../lib/examples';
import { DEFAULT_PLANS } from '../lib/billing/defaults';
import { DEFAULT_LEGAL_DOCS } from '../lib/legal-defaults';

const prisma = new PrismaClient();
const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

const APP_URL = (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
const DEMO_PASSWORD = 'Demo12345!';

function iso(offsetMs: number) {
  return new Date(Date.now() - offsetMs);
}

function log(time: Date, level: 'info' | 'warn' | 'error' | 'success', message: string, data?: Record<string, unknown>) {
  return { time: time.toISOString(), level, message, ...(data ? { data } : {}) };
}

function shareToken(seed: string) {
  return generateShareToken().replace(/[^a-zA-Z0-9]/g, '').slice(0, 10) + seed;
}

async function main() {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_PRODUCTION_SEED !== 'true') {
    throw new Error('禁止在生产环境执行演示种子数据；如确需执行，请显式设置 ALLOW_PRODUCTION_SEED=true，并注意会清空业务数据');
  }
  console.log('🌱 开始重置并填充 TestPilot AI 演示数据...');

  await prisma.ticketMessage.deleteMany();
  await prisma.supportTicket.deleteMany();
  await prisma.invoice.deleteMany();
  await prisma.billingOrder.deleteMany();
  await prisma.subscription.deleteMany();
  await prisma.legalDocument.deleteMany();
  await prisma.serviceIncident.deleteMany();
  await prisma.consentRecord.deleteMany();
  await prisma.dataRequest.deleteMany();
  await prisma.authToken.deleteMany();
  await prisma.emailLog.deleteMany();
  await prisma.adminAuditLog.deleteMany();
  await prisma.systemSetting.deleteMany();
  await prisma.comment.deleteMany();
  await prisma.defect.deleteMany();
  await prisma.report.deleteMany();
  await prisma.testResult.deleteMany();
  await prisma.testTask.deleteMany();
  await prisma.testCase.deleteMany();
  await prisma.application.deleteMany();
  await prisma.integration.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.device.deleteMany();
  await prisma.project.deleteMany();
  await prisma.membership.deleteMany();
  await prisma.team.deleteMany();
  await prisma.user.deleteMany();
  await prisma.plan.deleteMany();

  // ---------- 计费套餐 ----------
  await prisma.plan.createMany({
    data: DEFAULT_PLANS.map((plan) => ({
      code: plan.code,
      name: plan.name,
      description: plan.description,
      priceMonthly: plan.priceMonthly,
      priceYearly: plan.priceYearly,
      currency: plan.currency,
      trialDays: plan.trialDays,
      isPublic: true,
      isActive: true,
      highlight: Boolean(plan.highlight),
      sortOrder: plan.sortOrder,
      featuresJson: JSON.stringify(plan.features),
      limitsJson: JSON.stringify(plan.limits),
    })),
  });

  // ---------- 法务文档 ----------
  await prisma.legalDocument.createMany({
    data: DEFAULT_LEGAL_DOCS.map((doc) => ({
      slug: doc.slug,
      title: doc.title,
      version: doc.version,
      effectiveAt: new Date(),
      contentMd: doc.contentMd,
      published: true,
    })),
  });

  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const verifiedAt = new Date();

  const [demo, admin, tester, viewer, other] = await Promise.all([
    prisma.user.create({ data: { email: 'demo@aitest.local', name: '陈知行', passwordHash, notifyEmail: true, isPlatformAdmin: true, emailVerifiedAt: verifiedAt } }),
    prisma.user.create({ data: { email: 'admin@aitest.local', name: '林可欣', passwordHash, notifyEmail: true, isPlatformAdmin: true, emailVerifiedAt: verifiedAt } }),
    prisma.user.create({ data: { email: 'tester@aitest.local', name: '周予安', passwordHash, notifyEmail: true, emailVerifiedAt: verifiedAt } }),
    prisma.user.create({ data: { email: 'viewer@aitest.local', name: '顾言', passwordHash, notifyEmail: false, emailVerifiedAt: verifiedAt } }),
    prisma.user.create({ data: { email: 'other@aitest.local', name: '沈星河', passwordHash, notifyEmail: true, emailVerifiedAt: verifiedAt } }),
  ]);

  const team = await prisma.team.create({
    data: {
      name: 'TestPilot 演示团队',
      slug: 'testpilot-demo',
      plan: 'TEAM',
      ownerId: demo.id,
      createdAt: iso(45 * DAY),
      memberships: {
        create: [
          { userId: demo.id, role: 'OWNER', createdAt: iso(45 * DAY) },
          { userId: admin.id, role: 'ADMIN', createdAt: iso(43 * DAY) },
          { userId: tester.id, role: 'TESTER', createdAt: iso(41 * DAY) },
          { userId: viewer.id, role: 'VIEWER', createdAt: iso(38 * DAY) },
        ],
      },
    },
  });
  await prisma.subscription.create({
    data: {
      teamId: team.id,
      planCode: 'TEAM',
      status: 'ACTIVE',
      billingCycle: 'YEARLY',
      startedAt: iso(20 * DAY),
      currentPeriodStart: iso(20 * DAY),
      currentPeriodEnd: new Date(Date.now() + 345 * DAY),
      createdBy: demo.id,
    },
  });

  const otherTeam = await prisma.team.create({
    data: {
      name: '星河科技（隔离演示）',
      slug: 'xinghe-isolation',
      plan: 'TEAM',
      ownerId: other.id,
      createdAt: iso(20 * DAY),
      memberships: { create: [{ userId: other.id, role: 'OWNER', createdAt: iso(20 * DAY) }] },
    },
  });
  await prisma.subscription.create({
    data: {
      teamId: otherTeam.id,
      planCode: 'TEAM',
      status: 'ACTIVE',
      billingCycle: 'YEARLY',
      startedAt: iso(20 * DAY),
      currentPeriodStart: iso(20 * DAY),
      currentPeriodEnd: new Date(Date.now() + 345 * DAY),
      createdBy: other.id,
    },
  });

  // 主演示项目
  const project = await prisma.project.create({
    data: {
      teamId: team.id,
      name: '云享商城质量保障',
      key: 'MALL',
      description: '覆盖 Web 商城、移动 APP、会员小程序、极速快应用与订单 API 的多端质量保障项目。',
      ciToken: 'tp_live_demo_mall_7f4a9c2e1b6d8a3f5',
      ciTokenPrefix: tokenPrefix('tp_live_demo_mall_7f4a9c2e1b6d8a3f5'),
      qualityThreshold: 80,
      createdAt: iso(44 * DAY),
    },
  });

  const primaryBundle = await loadExampleBundle(project.id);
  console.log(`  ✓ 主项目已载入 ${primaryBundle.apps} 个应用与 ${primaryBundle.cases} 条示例用例`);

  // 第二个项目（用于项目切换与空状态演示）
  const project2 = await prisma.project.create({
    data: {
      teamId: team.id,
      name: '开放平台 API 治理',
      key: 'OPENAPI',
      description: '开放平台接口契约、鉴权与性能基线治理。',
      ciToken: 'tp_live_demo_openapi_2c9b8e4d7a1f6c3e0',
      ciTokenPrefix: tokenPrefix('tp_live_demo_openapi_2c9b8e4d7a1f6c3e0'),
      qualityThreshold: 85,
      createdAt: iso(18 * DAY),
    },
  });
  const openApiApp = await prisma.application.create({
    data: {
      projectId: project2.id,
      name: '开放平台订单 API',
      platform: 'API',
      baseUrl: `${APP_URL}/api/demo/echo`,
      repository: 'https://github.com/testpilot-demo/open-platform-api',
      requirementText: '订单查询接口需校验令牌，未授权请求返回 401；正常请求 1500ms 内返回 data.ok。',
      configJson: JSON.stringify({ allowLocal: true, basePath: '/api' }),
    },
  });
  await prisma.testCase.createMany({
    data: [
      {
        projectId: project2.id,
        applicationId: openApiApp.id,
        title: '开放平台订单查询契约校验',
        module: '接口契约',
        priority: 'P0',
        type: 'API',
        source: 'AI',
        stepsJson: JSON.stringify([
          {
            action: 'api_request',
            target: '/api/demo/echo',
            input: JSON.stringify({ method: 'GET', path: '/api/demo/echo', expectedStatus: 200, assertion: { path: 'data.ok', operator: 'eq', value: true }, assertions: [{ path: 'data.ok', operator: 'eq', value: true }] }),
            expectedResult: 'HTTP 200 且 data.ok=true',
          },
        ]),
        expectedResult: 'HTTP 200 且 data.ok=true',
        tagsJson: JSON.stringify(['api', 'contract']),
      },
      {
        projectId: project2.id,
        applicationId: openApiApp.id,
        title: '开放平台接口未授权访问拦截',
        module: '认证与权限',
        priority: 'P0',
        type: 'SECURITY',
        source: 'AI',
        stepsJson: JSON.stringify([
          {
            action: 'api_request',
            target: '/api/demo/echo',
            input: JSON.stringify({ method: 'GET', path: '/api/demo/echo', expectedStatus: 401, assertions: [{ path: 'error.code', operator: 'eq', value: 'UNAUTHORIZED' }] }),
            expectedResult: '未携带令牌返回 HTTP 401',
          },
        ]),
        expectedResult: '未携带令牌返回 HTTP 401',
        tagsJson: JSON.stringify(['api', 'auth']),
      },
    ],
  });

  // 隔离团队项目（验证多租户隔离）
  const isolatedProject = await prisma.project.create({
    data: {
      teamId: otherTeam.id,
      name: '星河支付中台',
      key: 'PAY',
      description: '星河科技内部支付中台测试项目（仅用于隔离验证）。',
      ciToken: 'tp_live_xinghe_pay_5b1e9f3c7a2d0e6b4',
      ciTokenPrefix: tokenPrefix('tp_live_xinghe_pay_5b1e9f3c7a2d0e6b4'),
      qualityThreshold: 80,
      createdAt: iso(19 * DAY),
    },
  });
  const isolatedApp = await prisma.application.create({
    data: {
      projectId: isolatedProject.id,
      name: '星河支付网关 Web',
      platform: 'WEB',
      baseUrl: 'https://pay.xinghe.example.com',
      configJson: '{}',
    },
  });
  await prisma.testCase.create({
    data: {
      projectId: isolatedProject.id,
      applicationId: isolatedApp.id,
      title: '星河支付网关首页可达',
      module: '核心流程',
      priority: 'P0',
      type: 'FUNCTIONAL',
      source: 'MANUAL',
      stepsJson: JSON.stringify([{ action: 'web_visit', target: '首页', input: 'https://pay.xinghe.example.com', expectedResult: '页面可达' }]),
      expectedResult: '页面可达',
    },
  });
  await prisma.defect.create({
    data: {
      projectId: isolatedProject.id,
      creatorId: other.id,
      title: '星河支付网关回调签名校验失败',
      description: '仅属于星河科技团队的缺陷，用于验证跨团队不可访问。',
      severity: 'HIGH',
      status: 'OPEN',
    },
  });

  const apps = await prisma.application.findMany({ where: { projectId: project.id } });
  const appByName = new Map(apps.map((app) => [app.name, app]));
  const webApp = appByName.get('云享商城 Web')!;
  const appApp = appByName.get('云享商城 App')!;
  const apiApp = appByName.get('订单服务 API')!;

  const cases = await prisma.testCase.findMany({ where: { projectId: project.id } });
  const caseByTitle = new Map(cases.map((item) => [item.title, item]));

  // ---------- 历史任务 A：Web 全量回归（全部通过） ----------
  const taskAStart = iso(6 * DAY + 2 * HOUR);
  const taskAFinish = iso(6 * DAY + 1 * HOUR + 30 * 60 * 1000);
  const taskA = await prisma.testTask.create({
    data: {
      projectId: project.id,
      applicationId: webApp.id,
      creatorId: demo.id,
      name: '云享商城 Web 全量回归（v3.2.0）',
      typesJson: JSON.stringify(['FUNCTIONAL', 'PERFORMANCE', 'UI_COMPATIBILITY', 'API', 'SECURITY_PRIVACY']),
      caseIdsJson: JSON.stringify(
        ['首页可达性与标题校验', '商品搜索与筛选流程', '购物车数量角标实时更新', '首页多视口 UI 兼容性检查', 'GET /api/demo/echo 正常响应与 JSON 断言'].map(
          (title) => caseByTitle.get(title)?.id ?? '',
        ),
      ),
      executionMode: 'HYBRID',
      status: 'COMPLETED',
      progress: 100,
      environment: '预发环境 Staging',
      browser: 'Chrome 131',
      startedAt: taskAStart,
      finishedAt: taskAFinish,
      createdAt: taskAStart,
    },
  });

  const at = (base: Date, offsetMs: number) => new Date(base.getTime() + offsetMs);
  const resultsA = [];
  resultsA.push(
    await prisma.testResult.create({
      data: {
        taskId: taskA.id,
        caseId: caseByTitle.get('首页可达性与标题校验')!.id,
        category: 'FUNCTIONAL',
        status: 'PASSED',
        durationMs: 1840,
        score: 100,
        metricsJson: JSON.stringify({
          executor: 'web-playwright',
          simulated: false,
          httpStatus: 200,
          title: 'TestPilot AI · AI 多端质量测试平台',
          consoleErrors: 0,
          pageErrors: 0,
          documentLoadMs: 820,
          renderCheckPerformed: true,
          url: `${APP_URL}/`,
        }),
        logsJson: JSON.stringify([
          log(at(taskAStart, 500), 'info', '创建 Web 执行会话（Playwright + 系统 Chrome）'),
          log(at(taskAStart, 1800), 'info', '导航至目标地址', { url: `${APP_URL}/` }),
          log(at(taskAStart, 3200), 'success', '页面加载完成，HTTP 200，标题校验通过'),
          log(at(taskAStart, 3600), 'success', '控制台错误 0，页面异常 0'),
        ]),
        artifactsJson: JSON.stringify([]),
        createdAt: at(taskAStart, 3600),
      },
    }),
  );
  resultsA.push(
    await prisma.testResult.create({
      data: {
        taskId: taskA.id,
        caseId: caseByTitle.get('商品搜索与筛选流程')!.id,
        category: 'FUNCTIONAL',
        status: 'PASSED',
        durationMs: 2120,
        score: 100,
        metricsJson: JSON.stringify({ executor: 'web-playwright', simulated: false, httpStatus: 200, stepsExecuted: 4, consoleErrors: 0, pageErrors: 0 }),
        logsJson: JSON.stringify([
          log(at(taskAStart, 4000), 'info', '打开商城首页并等待首屏渲染'),
          log(at(taskAStart, 5000), 'info', '输入关键词「无线耳机」并回车，展示 24 条结果'),
          log(at(taskAStart, 5600), 'success', '价格区间筛选生效，步骤断言全部通过'),
        ]),
        createdAt: at(taskAStart, 5600),
      },
    }),
  );
  resultsA.push(
    await prisma.testResult.create({
      data: {
        taskId: taskA.id,
        caseId: caseByTitle.get('首页多视口 UI 兼容性检查')!.id,
        category: 'UI_COMPATIBILITY',
        status: 'PASSED',
        durationMs: 2380,
        score: 100,
        metricsJson: JSON.stringify({
          executor: 'web-playwright',
          simulated: false,
          viewports: [
            { width: 1440, height: 900, overflow: false },
            { width: 390, height: 844, overflow: false },
          ],
          renderCheckPerformed: true,
          consoleErrors: 0,
        }),
        logsJson: JSON.stringify([
          log(at(taskAStart, 6000), 'info', '1440×900 视口检查：无横向溢出，核心入口可见'),
          log(at(taskAStart, 7200), 'info', '390×844 视口检查：无横向溢出，移动导航正常'),
          log(at(taskAStart, 7400), 'success', '双视口 UI 兼容性检查通过'),
        ]),
        createdAt: at(taskAStart, 7400),
      },
    }),
  );
  resultsA.push(
    await prisma.testResult.create({
      data: {
        taskId: taskA.id,
        caseId: caseByTitle.get('首页可达性与标题校验')!.id,
        category: 'PERFORMANCE',
        status: 'PASSED',
        durationMs: 1510,
        score: 94,
        metricsJson: JSON.stringify({
          executor: 'web-http-fallback',
          simulated: false,
          p95ResponseMs: 820.4,
          documentLoadMs: 860,
          thresholdMs: 3000,
          samples: 5,
          statusCode: 200,
        }),
        logsJson: JSON.stringify([
          log(at(taskAStart, 8000), 'info', '性能采样开始，共 5 次请求'),
          log(at(taskAStart, 9400), 'success', 'P95 响应时间 820.4ms，首屏文档加载 860ms，低于 3000ms 基线'),
        ]),
        createdAt: at(taskAStart, 9440),
      },
    }),
  );
  resultsA.push(
    await prisma.testResult.create({
      data: {
        taskId: taskA.id,
        caseId: caseByTitle.get('GET /api/demo/echo 正常响应与 JSON 断言')!.id,
        category: 'API',
        status: 'PASSED',
        durationMs: 68,
        score: 100,
        metricsJson: JSON.stringify({
          executor: 'api-http',
          simulated: false,
          method: 'GET',
          url: `${APP_URL}/api/demo/echo`,
          statusCode: 200,
          responseTimeMs: 46.2,
          assertions: [
            { path: 'data.ok', operator: 'eq', expected: true, actual: true, pass: true },
            { path: 'data.service', operator: 'eq', expected: 'order-api', actual: 'order-api', pass: true },
          ],
        }),
        logsJson: JSON.stringify([
          log(at(taskAStart, 10000), 'info', '发起 GET 请求', { url: `${APP_URL}/api/demo/echo` }),
          log(at(taskAStart, 10060), 'success', '状态码 200，2 项 JSON 断言全部通过，耗时 46.2ms'),
        ]),
        artifactsJson: JSON.stringify([{ type: 'response', name: '响应摘要 JSON', description: '{"ok":true,"data":{"ok":true,"service":"order-api"}}' }]),
        createdAt: at(taskAStart, 10080),
      },
    }),
  );
  resultsA.push(
    await prisma.testResult.create({
      data: {
        taskId: taskA.id,
        caseId: caseByTitle.get('首页可达性与标题校验')!.id,
        category: 'SECURITY_PRIVACY',
        status: 'PASSED',
        durationMs: 120,
        score: 95,
        metricsJson: JSON.stringify({
          executor: 'api-http',
          simulated: false,
          privacyScore: 95,
          statusCode: 200,
          issues: ['响应未显式声明 HSTS 预加载策略（本地 HTTP 演示目标不扣分）'],
        }),
        logsJson: JSON.stringify([
          log(at(taskAStart, 10600), 'info', '检查安全响应头与响应体敏感信息'),
          log(at(taskAStart, 10720), 'success', '未发现敏感信息泄露，安全隐私评分 95.0'),
        ]),
        createdAt: at(taskAStart, 10740),
      },
    }),
  );

  // 重新查询以包含 testCase（用于汇总 P0 判定）
  const taskAResults = await prisma.testResult.findMany({
    where: { taskId: taskA.id },
    include: { testCase: { select: { id: true, title: true, priority: true, type: true } } },
    orderBy: { createdAt: 'asc' },
  });
  const summaryA = summarizeResults(taskAResults as ScorableResult[], 80);
  const tokenA = shareToken('a7f3');
  const reportA = await prisma.report.create({
    data: {
      taskId: taskA.id,
      projectId: project.id,
      score: summaryA.score,
      summaryJson: JSON.stringify(summaryA),
      trendJson: JSON.stringify([{ date: taskAFinish.toISOString(), score: summaryA.score, passRate: summaryA.passRate }]),
      shareToken: tokenA,
      createdAt: taskAFinish,
    },
  });

  // ---------- 历史任务 B：App 发布前巡检（含 P0 失败，门禁阻断） ----------
  const taskBStart = iso(3 * DAY + 3 * HOUR);
  const taskBFinish = iso(3 * DAY + 2 * HOUR + 20 * 60 * 1000);
  const taskB = await prisma.testTask.create({
    data: {
      projectId: project.id,
      applicationId: appApp.id,
      creatorId: demo.id,
      name: '云享商城 App v3.2.1 发布前巡检',
      typesJson: JSON.stringify(['FUNCTIONAL', 'PERFORMANCE', 'UI_COMPATIBILITY', 'API', 'SECURITY_PRIVACY']),
      caseIdsJson: JSON.stringify(
        ['冷启动与登录状态恢复', '弱网下商品列表加载与重试', '支付确认页金额一致性'].map((title) => caseByTitle.get(title)?.id ?? ''),
      ),
      executionMode: 'AI_AUTONOMOUS',
      status: 'COMPLETED',
      progress: 100,
      environment: 'iOS 17 模拟设备（演示）',
      browser: 'Safari',
      startedAt: taskBStart,
      finishedAt: taskBFinish,
      createdAt: taskBStart,
    },
  });

  const simLogs = (start: Date, messages: string[]) => {
    const prefix = '模拟执行：真实云真机与 Appium 适配器尚未接入，以下日志由演示适配器生成';
    return JSON.stringify([log(start, 'warn', prefix), ...messages.map((message, index) => log(new Date(start.getTime() + (index + 1) * 900), 'info', message))]);
  };

  const bCold = await prisma.testResult.create({
    data: {
      taskId: taskB.id,
      caseId: caseByTitle.get('冷启动与登录状态恢复')!.id,
      category: 'FUNCTIONAL',
      status: 'PASSED',
      durationMs: 1850,
      score: 100,
      metricsJson: JSON.stringify({ simulated: true, executor: 'simulated', adapter: 'APP 模拟适配器', platform: 'APP', coldStartMs: 1840, crashCount: 0, anrCount: 0 }),
      logsJson: simLogs(taskBStart, ['启动 App 并等待首页渲染', '读取本地会话令牌，自动恢复登录态', '步骤断言通过']),
      createdAt: at(taskBStart, 9000),
    },
  });
  const bWeak = await prisma.testResult.create({
    data: {
      taskId: taskB.id,
      caseId: caseByTitle.get('弱网下商品列表加载与重试')!.id,
      category: 'FUNCTIONAL',
      status: 'FAILED',
      durationMs: 15300,
      score: 45,
      errorMessage: '步骤 3 断言失败：弱网重试 3 次后商品列表仍为空白，检测到未捕获网络异常',
      metricsJson: JSON.stringify({ simulated: true, executor: 'simulated', adapter: 'APP 模拟适配器', platform: 'APP', retries: 3, crashCount: 0, anrCount: 0 }),
      logsJson: simLogs(taskBStart, ['限制网络为 2G 并丢包 70%，展示加载占位符', '网络恢复后点击重试按钮', '重试 3 次后商品列表仍为空白，断言失败']),
      createdAt: at(taskBStart, 26000),
    },
  });
  const bPayment = await prisma.testResult.create({
    data: {
      taskId: taskB.id,
      caseId: caseByTitle.get('支付确认页金额一致性')!.id,
      category: 'FUNCTIONAL',
      status: 'FAILED',
      durationMs: 4200,
      score: 35,
      errorMessage: '模拟断言失败：确认页应付金额 ¥299.00 与商品明细合计 ¥309.00 不一致（差额 ¥10.00）',
      metricsJson: JSON.stringify({ simulated: true, executor: 'simulated', adapter: 'APP 模拟适配器', platform: 'APP', expectedAmount: 299, actualAmount: 309, crashCount: 0, anrCount: 0 }),
      logsJson: simLogs(taskBStart, ['选择 2 件商品并使用满 300 减 10 优惠券', '确认页展示应付金额 ¥299.00', '商品明细合计 ¥309.00，运费 ¥10.00，优惠未正确计入，断言失败']),
      createdAt: at(taskBStart, 31000),
    },
  });
  await prisma.testResult.create({
    data: {
      taskId: taskB.id,
      caseId: caseByTitle.get('冷启动与登录状态恢复')!.id,
      category: 'PERFORMANCE',
      status: 'FAILED',
      durationMs: 3240,
      score: 55,
      errorMessage: '冷启动耗时 3120ms 超出 2500ms 基线，卡顿帧 23 帧',
      metricsJson: JSON.stringify({ simulated: true, executor: 'simulated', adapter: 'APP 模拟适配器', platform: 'APP', coldStartMs: 3120, p95ResponseMs: 2480, crashCount: 1, anrCount: 0, fps: 42, jankFrames: 23 }),
      logsJson: simLogs(taskBStart, ['采集 5 次冷启动数据', '平均冷启动 3120ms，超出 2500ms 基线', '启动过程检测到 1 次崩溃与 23 个卡顿帧']),
      createdAt: at(taskBStart, 35000),
    },
  });
  await prisma.testResult.create({
    data: {
      taskId: taskB.id,
      caseId: caseByTitle.get('冷启动与登录状态恢复')!.id,
      category: 'UI_COMPATIBILITY',
      status: 'PASSED',
      durationMs: 2600,
      score: 92,
      metricsJson: JSON.stringify({ simulated: true, executor: 'simulated', adapter: 'APP 模拟适配器', platform: 'APP', viewports: ['390x844', '430x932'], overflow: false }),
      logsJson: simLogs(taskBStart, ['检查 390×844 与 430×932 视口', '导航栏与商品卡片无重叠，按钮可点击']),
      createdAt: at(taskBStart, 38000),
    },
  });
  await prisma.testResult.create({
    data: {
      taskId: taskB.id,
      caseId: caseByTitle.get('冷启动与登录状态恢复')!.id,
      category: 'API',
      status: 'PASSED',
      durationMs: 880,
      score: 100,
      metricsJson: JSON.stringify({ simulated: true, executor: 'simulated', adapter: 'APP 模拟适配器', platform: 'APP', statusCode: 200 }),
      logsJson: simLogs(taskBStart, ['校验 App 调用的订单接口契约', '状态码 200，字段结构符合预期']),
      createdAt: at(taskBStart, 40000),
    },
  });
  await prisma.testResult.create({
    data: {
      taskId: taskB.id,
      caseId: caseByTitle.get('冷启动与登录状态恢复')!.id,
      category: 'SECURITY_PRIVACY',
      status: 'PASSED',
      durationMs: 1200,
      score: 95,
      metricsJson: JSON.stringify({ simulated: true, executor: 'simulated', adapter: 'APP 模拟适配器', platform: 'APP', privacyScore: 95, issues: [] }),
      logsJson: simLogs(taskBStart, ['检查权限申请清单与本地敏感数据存储', '未发现超范围权限申请，隐私评分 95.0']),
      createdAt: at(taskBStart, 42000),
    },
  });

  const taskBResults = await prisma.testResult.findMany({
    where: { taskId: taskB.id },
    include: { testCase: { select: { id: true, title: true, priority: true, type: true } } },
    orderBy: { createdAt: 'asc' },
  });
  const summaryB = summarizeResults(taskBResults as ScorableResult[], 80);
  const tokenB = shareToken('b9c1');
  const reportB = await prisma.report.create({
    data: {
      taskId: taskB.id,
      projectId: project.id,
      score: summaryB.score,
      summaryJson: JSON.stringify(summaryB),
      trendJson: JSON.stringify([
        { date: taskAFinish.toISOString(), score: summaryA.score, passRate: summaryA.passRate },
        { date: taskBFinish.toISOString(), score: summaryB.score, passRate: summaryB.passRate },
      ]),
      shareToken: tokenB,
      createdAt: taskBFinish,
    },
  });

  // 回写任务汇总中的报告 ID
  await prisma.testTask.update({
    where: { id: taskA.id },
    data: { summaryJson: JSON.stringify({ ...summaryA, reportId: reportA.id, generatedAt: taskAFinish.toISOString() }) },
  });
  await prisma.testTask.update({
    where: { id: taskB.id },
    data: { summaryJson: JSON.stringify({ ...summaryB, reportId: reportB.id, generatedAt: taskBFinish.toISOString() }) },
  });

  // ---------- 历史任务 C：取消的 API 冒烟任务 ----------
  const taskCStart = iso(1 * DAY + 4 * HOUR);
  const taskCFinish = iso(1 * DAY + 3 * HOUR + 58 * 60 * 1000);
  const taskC = await prisma.testTask.create({
    data: {
      projectId: project.id,
      applicationId: apiApp.id,
      creatorId: tester.id,
      name: '订单服务 API 冒烟测试（手动取消）',
      typesJson: JSON.stringify(['FUNCTIONAL', 'API', 'PERFORMANCE']),
      caseIdsJson: JSON.stringify(
        ['GET /api/demo/echo 正常响应与 JSON 断言', '订单接口未授权访问拦截'].map((title) => caseByTitle.get(title)?.id ?? ''),
      ),
      executionMode: 'SCRIPT',
      status: 'CANCELLED',
      progress: 40,
      environment: '预发环境 Staging',
      browser: '不适用（接口请求）',
      startedAt: taskCStart,
      finishedAt: taskCFinish,
      summaryJson: JSON.stringify({ cancelled: true, reason: '用户手动取消任务，剩余步骤未执行' }),
      createdAt: taskCStart,
    },
  });
  await prisma.testResult.create({
    data: {
      taskId: taskC.id,
      caseId: caseByTitle.get('GET /api/demo/echo 正常响应与 JSON 断言')!.id,
      category: 'FUNCTIONAL',
      status: 'PASSED',
      durationMs: 54,
      score: 100,
      metricsJson: JSON.stringify({ executor: 'api-http', simulated: false, statusCode: 200, responseTimeMs: 41.5, assertions: [{ path: 'data.ok', operator: 'eq', expected: true, actual: true, pass: true }] }),
      logsJson: JSON.stringify([
        log(taskCStart, 'info', '发起 GET 请求', { url: `${APP_URL}/api/demo/echo` }),
        log(at(taskCStart, 54), 'success', '状态码 200，断言通过'),
      ]),
      createdAt: at(taskCStart, 60),
    },
  });
  await prisma.testResult.create({
    data: {
      taskId: taskC.id,
      caseId: caseByTitle.get('订单接口未授权访问拦截')!.id,
      category: 'API',
      status: 'FAILED',
      durationMs: 48,
      score: 35,
      errorMessage: '期望 HTTP 401，实际返回 200 且响应包含业务数据 data.ok=true',
      metricsJson: JSON.stringify({ executor: 'api-http', simulated: false, statusCode: 200, expectedStatus: 401, responseTimeMs: 38.1, assertions: [] }),
      logsJson: JSON.stringify([
        log(at(taskCStart, 120), 'info', '发起 GET 请求', { url: `${APP_URL}/api/demo/echo?scenario=unauthorized` }),
        log(at(taskCStart, 168), 'error', '状态码断言失败：期望 401，实际 200'),
      ]),
      createdAt: at(taskCStart, 180),
    },
  });

  // ---------- 缺陷闭环 ----------
  const defectPayment = await prisma.defect.create({
    data: {
      projectId: project.id,
      resultId: bPayment.id,
      creatorId: demo.id,
      assigneeId: tester.id,
      title: '支付确认页应付金额与商品明细合计不一致',
      description:
        '在「云享商城 App v3.2.1 发布前巡检」中，支付确认页展示应付金额 ¥299.00，但商品明细合计 + 运费 - 优惠后应为 ¥309.00，差额 ¥10.00。用户可能因错误金额下单，属于发布阻断问题。',
      reproSteps: '1. 登录测试账号并选择 2 件合计 ¥309.00 的商品\n2. 进入结算页使用「满 300 减 10」优惠券\n3. 进入订单确认页查看应付金额\n4. 对比应付金额与商品明细合计',
      expectedResult: '应付金额 ¥299.00，且明细中明确展示优惠 -¥10.00',
      actualResult: '应付金额 ¥299.00，但商品明细合计仍为 ¥309.00 且未展示优惠行，金额计算不一致',
      environment: 'iOS 17 模拟设备（演示） / App v3.2.1 (3210)',
      severity: 'CRITICAL',
      status: 'IN_PROGRESS',
      externalKey: 'DEMO-128',
      externalSystem: 'WEBHOOK',
      attachmentsJson: JSON.stringify([{ type: 'log', name: 'task-b-payment.log', url: `/tasks/${taskB.id}` }]),
      createdAt: at(taskBFinish, 30 * 60 * 1000),
      updatedAt: at(taskBFinish, 15 * 60 * 1000),
    },
  });

  const defectWeak = await prisma.defect.create({
    data: {
      projectId: project.id,
      resultId: bWeak.id,
      creatorId: demo.id,
      assigneeId: admin.id,
      title: '弱网重试 3 次后商品列表仍为空白',
      description: '弱网恢复并点击重试按钮后，商品列表区域始终为空白，怀疑重试逻辑未重置加载状态。',
      reproSteps: '1. 将网络限制为 2G 并丢包 70%\n2. 进入首页商品列表\n3. 恢复网络后点击重试按钮\n4. 观察列表区域',
      expectedResult: '重试后商品列表正常展示',
      actualResult: '重试 3 次后仍为空白，控制台出现未捕获网络异常',
      environment: 'iOS 17 模拟设备（演示） / App v3.2.1',
      severity: 'HIGH',
      status: 'OPEN',
      createdAt: at(taskBFinish, 20 * 60 * 1000),
    },
  });

  const defectPerf = await prisma.defect.create({
    data: {
      projectId: project.id,
      resultId: bCold.id,
      creatorId: tester.id,
      assigneeId: demo.id,
      title: 'App 冷启动耗时 3120ms 超出基线并伴随卡顿帧',
      description: '发布前巡检性能采样显示平均冷启动 3120ms，超出 2500ms 基线，且启动过程存在 1 次崩溃、23 个卡顿帧。',
      reproSteps: '1. 清除 App 后台进程\n2. 冷启动 App 并记录启动耗时\n3. 重复 5 次取平均值',
      expectedResult: '平均冷启动耗时 ≤ 2500ms，无崩溃',
      actualResult: '平均冷启动 3120ms，检测到 1 次崩溃、23 个卡顿帧',
      environment: 'iOS 17 模拟设备（演示） / App v3.2.1',
      severity: 'MEDIUM',
      status: 'OPEN',
      createdAt: at(taskBFinish, 10 * 60 * 1000),
    },
  });

  await prisma.defect.create({
    data: {
      projectId: project.id,
      creatorId: tester.id,
      assigneeId: tester.id,
      title: 'Web 结算页错误提示对比度偏低',
      description: '结算页表单校验提示使用浅灰文字，低亮度屏幕上辨识度较差。',
      reproSteps: '1. 打开 Web 结算页\n2. 留空手机号提交\n3. 观察错误提示颜色',
      expectedResult: '错误提示对比度 ≥ 4.5:1',
      actualResult: '提示文字与背景对比度约 3.1:1',
      environment: 'Chrome 131 / 预发环境',
      severity: 'LOW',
      status: 'CLOSED',
      createdAt: iso(12 * DAY),
      updatedAt: iso(9 * DAY),
    },
  });

  await prisma.comment.createMany({
    data: [
      {
        defectId: defectPayment.id,
        authorId: admin.id,
        body: '已在测试环境复现，优惠券分摊逻辑在 v3.2.1 有改动，建议优先排查订单金额计算服务。',
        createdAt: at(taskBFinish, 25 * 60 * 1000),
      },
      {
        defectId: defectPayment.id,
        authorId: tester.id,
        body: '正在定位，初步判断是优惠金额未回写到明细行，已补充接口请求日志。',
        createdAt: at(taskBFinish, 12 * 60 * 1000),
      },
      {
        defectId: defectWeak.id,
        authorId: admin.id,
        body: '麻烦补充 Android 14 模拟设备上的复现结果，确认是否两端一致。',
        createdAt: at(taskBFinish, 8 * 60 * 1000),
      },
    ],
  });

  // ---------- 设备资源 ----------
  await prisma.device.createMany({
    data: [
      {
        teamId: team.id,
        name: 'Chrome 131 · macOS 云浏览器',
        platform: 'WEB',
        kind: 'CLOUD',
        status: 'AVAILABLE',
        location: '华东云资源池',
        capabilitiesJson: JSON.stringify(['Chromium 131', '1440×900', 'Playwright 执行', '截图采集']),
        osVersion: 'macOS 14',
      },
      {
        teamId: team.id,
        name: 'iPhone 15 · iOS 17 模拟设备',
        platform: 'APP',
        kind: 'CLOUD',
        status: 'IN_USE',
        location: '演示资源池（模拟）',
        capabilitiesJson: JSON.stringify(['iOS 17', '390×844', 'Appium 适配器（规划中）', '模拟执行结果']),
        osVersion: 'iOS 17.5',
        currentTaskName: '云享商城 App v3.2.1 发布前巡检',
      },
      {
        teamId: team.id,
        name: 'Pixel 8 · Android 14 云真机',
        platform: 'APP',
        kind: 'CLOUD',
        status: 'AVAILABLE',
        location: '演示资源池（模拟）',
        capabilitiesJson: JSON.stringify(['Android 14', '1080×2400', '崩溃日志采集', '模拟执行结果']),
        osVersion: 'Android 14',
      },
      {
        teamId: team.id,
        name: '微信开发者工具 · 小程序模拟器',
        platform: 'MINI_PROGRAM',
        kind: 'LOCAL',
        status: 'AVAILABLE',
        location: '本地开发机（未连接 Agent）',
        capabilitiesJson: JSON.stringify(['微信基础库 3.4', '小程序预览', '需本地 Agent']),
        osVersion: 'macOS 14',
      },
      {
        teamId: team.id,
        name: '快应用调试器 · 本地节点',
        platform: 'QUICK_APP',
        kind: 'LOCAL',
        status: 'OFFLINE',
        location: '本地开发机（未连接 Agent）',
        capabilitiesJson: JSON.stringify(['快应用引擎 1090', 'rpk 调试', '需本地 Agent']),
        osVersion: 'macOS 14',
      },
      {
        teamId: team.id,
        name: '订单 API 测试网关',
        platform: 'API',
        kind: 'CLOUD',
        status: 'AVAILABLE',
        location: '预发环境 Staging',
        capabilitiesJson: JSON.stringify(['HTTP/HTTPS', 'JSON 断言', '安全响应头检查', 'P95 性能采样']),
        osVersion: 'Node.js 20',
      },
    ],
  });

  // ---------- 集成中心 ----------
  const webhookConfig = {
    url: `${APP_URL}/api/demo/webhook`,
    secret: 'demo-webhook-secret',
    events: ['task.completed', 'task.failed', 'defect.created', 'defect.assigned', 'report.ready'],
    allowLocal: true,
    syncDefects: true,
  };
  await prisma.integration.create({
    data: {
      projectId: project.id,
      type: 'WEBHOOK',
      name: '演示 Webhook 接收端',
      configEncryptedJson: encryptJson(webhookConfig, 'integrations'),
      enabled: true,
      lastStatus: 'SUCCESS',
      lastMessage: '测试消息发送成功（本地演示接收端）',
      lastUsedAt: iso(2 * HOUR),
    },
  });
  const jiraConfig = {
    baseUrl: 'https://your-domain.atlassian.net',
    projectKey: 'MALL',
    email: 'qa@example.com',
    apiToken: 'demo-jira-api-token-not-real',
    events: ['defect.created', 'task.failed'],
    syncDefects: true,
  };
  await prisma.integration.create({
    data: {
      projectId: project.id,
      type: 'JIRA',
      name: 'Jira 缺陷同步（未启用示例）',
      configEncryptedJson: encryptJson(jiraConfig, 'integrations'),
      enabled: false,
      lastStatus: null,
      lastMessage: '尚未测试连接',
    },
  });

  // ---------- 审计日志 ----------
  await prisma.auditLog.createMany({
    data: [
      { teamId: team.id, actorId: demo.id, action: 'team.created', target: `team:${team.id}`, metadataJson: JSON.stringify({ name: team.name }), createdAt: iso(45 * DAY) },
      { teamId: team.id, actorId: demo.id, action: 'member.invited', target: `user:${admin.id}`, metadataJson: JSON.stringify({ email: admin.email, role: 'ADMIN' }), createdAt: iso(43 * DAY) },
      { teamId: team.id, actorId: demo.id, action: 'project.created', target: `project:${project.id}`, metadataJson: JSON.stringify({ name: project.name, key: project.key }), createdAt: iso(44 * DAY) },
      { teamId: team.id, actorId: demo.id, action: 'application.created', target: `application:${webApp.id}`, metadataJson: JSON.stringify({ name: webApp.name, platform: webApp.platform }), createdAt: iso(44 * DAY + 5 * 60 * 1000) },
      { teamId: team.id, actorId: demo.id, action: 'case.generated', target: `project:${project.id}`, metadataJson: JSON.stringify({ count: 6, provider: 'rule' }), createdAt: iso(44 * DAY + 10 * 60 * 1000) },
      { teamId: team.id, actorId: demo.id, action: 'task.completed', target: `task:${taskA.id}`, metadataJson: JSON.stringify({ score: summaryA.score, reportId: reportA.id }), createdAt: taskAFinish },
      { teamId: team.id, actorId: demo.id, action: 'task.completed', target: `task:${taskB.id}`, metadataJson: JSON.stringify({ score: summaryB.score, gatePassed: summaryB.gate.passed, reportId: reportB.id }), createdAt: taskBFinish },
      { teamId: team.id, actorId: demo.id, action: 'defect.created', target: `defect:${defectPayment.id}`, metadataJson: JSON.stringify({ title: defectPayment.title, severity: 'CRITICAL' }), createdAt: at(taskBFinish, 30 * 60 * 1000) },
      { teamId: team.id, actorId: tester.id, action: 'task.cancelled', target: `task:${taskC.id}`, metadataJson: JSON.stringify({ reason: '用户手动取消' }), createdAt: taskCFinish },
      { teamId: team.id, actorId: admin.id, action: 'integration.tested', target: 'integration:webhook', metadataJson: JSON.stringify({ type: 'WEBHOOK', success: true }), createdAt: iso(2 * HOUR) },
    ],
  });

  // ---------- 客服工单 / SLA ----------
  const ticket1 = await prisma.supportTicket.create({
    data: {
      ticketNo: 'TK-2026-0001',
      teamId: team.id,
      creatorId: demo.id,
      assigneeId: admin.id,
      subject: '如何为团队增加并发测试任务配额？',
      category: 'BILLING',
      priority: 'NORMAL',
      status: 'RESOLVED',
      description: '当前团队计划为 TEAM，本月测试任务接近上限，想了解升级 BUSINESS 套餐后的配额与生效方式。',
      slaResponseDueAt: new Date(iso(2 * DAY).getTime() + 8 * 60 * 60 * 1000),
      slaResolveDueAt: new Date(iso(2 * DAY).getTime() + 3 * DAY),
      firstRespondedAt: new Date(iso(2 * DAY).getTime() + 45 * 60 * 1000),
      resolvedAt: new Date(iso(2 * DAY).getTime() + 3 * 60 * 60 * 1000),
      satisfaction: 5,
      satisfactionComment: '响应及时，说明清晰。',
      createdAt: iso(2 * DAY),
    },
  });
  await prisma.ticketMessage.createMany({
    data: [
      {
        ticketId: ticket1.id,
        authorId: demo.id,
        authorType: 'USER',
        body: '本月任务数快到上限了，升级 BUSINESS 后什么时候生效？历史数据会保留吗？',
        createdAt: iso(2 * DAY),
      },
      {
        ticketId: ticket1.id,
        authorId: admin.id,
        authorType: 'STAFF',
        body: '您好，管理员确认收款后套餐立即生效，新周期按年/按月重新计算配额，历史项目、用例、报告与缺陷数据完整保留。',
        createdAt: new Date(iso(2 * DAY).getTime() + 45 * 60 * 1000),
      },
    ],
  });

  const ticket2 = await prisma.supportTicket.create({
    data: {
      ticketNo: 'TK-2026-0002',
      teamId: team.id,
      creatorId: tester.id,
      subject: 'Web 执行器在预发环境偶发超时',
      category: 'TECHNICAL',
      priority: 'HIGH',
      status: 'IN_PROGRESS',
      description: '预发环境偶发页面加载超时，怀疑与目标站点响应慢有关，需要协助排查。',
      slaResponseDueAt: new Date(Date.now() + 2 * 60 * 60 * 1000),
      slaResolveDueAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      createdAt: iso(1 * HOUR),
    },
  });
  await prisma.ticketMessage.createMany({
    data: [
      {
        ticketId: ticket2.id,
        authorId: tester.id,
        authorType: 'USER',
        body: '任务执行时偶发 Navigation timeout 30000ms，请协助确认是否为平台侧问题。',
        createdAt: iso(1 * HOUR),
      },
      {
        ticketId: ticket2.id,
        authorId: admin.id,
        authorType: 'STAFF',
        body: '已收到，我们正在核对同一时段的任务执行日志，稍后同步进展。',
        createdAt: iso(50 * 60 * 1000),
      },
    ],
  });

  // ---------- 服务状态事件 ----------
  await prisma.serviceIncident.createMany({
    data: [
      {
        title: '执行队列调度延迟升高（已恢复）',
        status: 'RESOLVED',
        impact: 'MINOR',
        componentsJson: JSON.stringify(['执行队列', '任务调度']),
        body: '部分定时任务入队出现约 2 分钟延迟，原因为队列 worker 扩容期间连接抖动。已恢复并补充监控告警。',
        startedAt: iso(5 * DAY),
        resolvedAt: new Date(iso(5 * DAY).getTime() + 40 * 60 * 1000),
        published: true,
        createdBy: admin.id,
      },
    ],
  });

  // ---------- 计费订单 / 发票 ----------
  const paidOrder = await prisma.billingOrder.create({
    data: {
      orderNo: 'TP-ORD-2026-0001',
      teamId: team.id,
      planCode: 'TEAM',
      billingCycle: 'YEARLY',
      amount: 2990,
      currency: 'CNY',
      status: 'PAID',
      paymentMethod: 'BANK_TRANSFER',
      paymentReference: 'DEMO-TXN-2026-0001',
      paidAt: iso(20 * DAY),
      confirmedBy: admin.email,
      invoiceTitle: '示例科技有限公司',
      invoiceTaxNo: '91310000DEMO00001X',
      invoiceEmail: demo.email,
      remark: '演示团队年度订阅（线下转账已确认）',
      createdBy: demo.id,
      createdAt: iso(21 * DAY),
    },
  });
  await prisma.invoice.create({
    data: {
      invoiceNo: 'TP-INV-2026-0001',
      orderId: paidOrder.id,
      title: '示例科技有限公司',
      taxNo: '91310000DEMO00001X',
      email: demo.email,
      amount: 2990,
      status: 'ISSUED',
      invoiceUrl: `${APP_URL}/billing`,
      remark: '演示发票，仅用于流程展示',
      issuedAt: iso(18 * DAY),
      createdAt: iso(19 * DAY),
    },
  });

  await prisma.billingOrder.create({
    data: {
      orderNo: 'TP-ORD-2026-0002',
      teamId: team.id,
      planCode: 'BUSINESS',
      billingCycle: 'MONTHLY',
      amount: 999,
      currency: 'CNY',
      status: 'PENDING',
      invoiceTitle: '示例科技有限公司',
      invoiceTaxNo: '91310000DEMO00001X',
      invoiceEmail: demo.email,
      remark: '待付款演示订单',
      createdBy: demo.id,
      createdAt: iso(1 * DAY),
    },
  });

  // ---------- 邮件日志 ----------
  await prisma.emailLog.createMany({
    data: [
      {
        toEmail: demo.email,
        subject: '【TestPilot AI】订单已支付 TP-ORD-2026-0001',
        template: 'order_paid',
        provider: 'log',
        status: 'LOGGED',
        metaJson: JSON.stringify({ demo: true }),
        createdAt: iso(20 * DAY),
      },
      {
        toEmail: demo.email,
        subject: '【TestPilot AI】发票已开具 TP-INV-2026-0001',
        template: 'invoice_issued',
        provider: 'log',
        status: 'LOGGED',
        metaJson: JSON.stringify({ demo: true }),
        createdAt: iso(18 * DAY),
      },
    ],
  });

  console.log('✅ 演示数据填充完成');
  console.log(`   主项目: ${project.name}（${cases.length} 条用例 / 3 个历史任务 / 2 份报告）`);
  console.log(`   分享报告 A: /share/report/${tokenA}`);
  console.log(`   分享报告 B: /share/report/${tokenB}`);
  console.log(`   演示账号: demo@aitest.local / ${DEMO_PASSWORD}`);
}

main()
  .catch((error) => {
    console.error('❌ 种子数据填充失败', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
