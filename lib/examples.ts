import { prisma } from '@/lib/db/prisma';
import { getEnv } from '@/lib/config';
import type { CaseStep } from './ai/types';

function step(action: string, target: string, input: string, expected: string): CaseStep {
  return { action, target, input, expected };
}

export const EXAMPLE_APPS = [
  {
    name: '云享商城 Web',
    platform: 'WEB',
    baseUrl: '__APP_URL__/',
    repository: 'https://github.com/testpilot-demo/mall-web',
    packageUrl: null as string | null,
    packageName: null as string | null,
    packageSize: null as number | null,
    requirementText:
      '商城首页需在 2 秒内完成首屏渲染，展示商品推荐与活动入口；支持商品搜索、购物车数量同步与结算页表单校验；未登录用户进入结算页需先登录；在 375px、768px、1440px 视口下无横向溢出。',
    configJson: JSON.stringify({ allowLocal: true, framework: 'Next.js', note: '本地演示目标指向 TestPilot 官网，用于真实 Web 检查' }),
  },
  {
    name: '云享商城 App',
    platform: 'APP',
    baseUrl: 'https://m.yunxiang.example.com',
    repository: 'https://github.com/testpilot-demo/mall-app',
    packageUrl: 'https://downloads.yunxiang.example.com/mall-app-3.2.1.apk',
    packageName: 'com.yunxiang.mall',
    packageSize: 48234496,
    requirementText:
      'App 冷启动时间低于 2.5 秒；支持登录状态恢复、弱网下商品列表重试与支付确认页金额一致性校验；弱网或异常时不得崩溃。',
    configJson: JSON.stringify({ version: '3.2.1', build: '3210', minSdk: '24', mockOnly: '真实设备与 Appium 适配器尚未接入，执行结果明确标注为模拟' }),
  },
  {
    name: '云享会员小程序',
    platform: 'MINI_PROGRAM',
    baseUrl: null,
    repository: null,
    packageUrl: 'https://downloads.yunxiang.example.com/member-mini-2.8.0.zip',
    packageName: 'wx8f2c1a90d3b7e6f4',
    packageSize: 18874368,
    requirementText:
      '首次进入需说明信息收集用途并获取授权；用户拒绝授权后仍可浏览商品；购物车加入与结算需校验登录态。',
    configJson: JSON.stringify({ appId: 'wx8f2c1a90d3b7e6f4', version: '2.8.0', mockOnly: '未接入小程序运行环境' }),
  },
  {
    name: '云享极速快应用',
    platform: 'QUICK_APP',
    baseUrl: null,
    repository: null,
    packageUrl: 'https://downloads.yunxiang.example.com/quick-weather-1.4.0.rpk',
    packageName: 'com.yunxiang.quickweather',
    packageSize: 9437184,
    requirementText:
      '快应用首页展示天气与空气质量；城市切换 1 秒内刷新并持久化；深色模式下文字对比度符合可读性要求。',
    configJson: JSON.stringify({ version: '1.4.0', vendor: 'quickapp', mockOnly: '未接入快应用运行时' }),
  },
  {
    name: '订单服务 API',
    platform: 'API',
    baseUrl: '__APP_URL__',
    repository: 'https://github.com/testpilot-demo/order-api',
    packageUrl: null,
    packageName: null,
    packageSize: null,
    requirementText:
      '订单查询接口 GET /api/demo/echo 返回 JSON：{ ok, data: { ok, service } }；未授权请求应返回 401；缺少参数返回 400；核心接口 P95 响应时间低于 1500ms。',
    configJson: JSON.stringify({ allowLocal: true, basePath: '/api', specUrl: '__APP_URL__/api/demo/openapi', note: '本地演示接口，可真实发起 HTTP 断言' }),
  },
] as const;

export const EXAMPLE_CASES = [
  {
    appName: '云享商城 Web',
    title: '首页可达性与标题校验',
    module: '核心流程',
    priority: 'P0',
    type: 'FUNCTIONAL',
    source: 'AI',
    expectedResult: '首页返回 2xx/3xx，标题包含品牌信息，且控制台无错误',
    tags: ['smoke', 'web'],
    steps: [
      step('web_visit', '应用首页', '__APP_URL__/', '页面成功加载，HTTP 状态正常'),
      step('assert', 'document.title', '读取页面标题', '标题非空且包含商城或品牌关键词'),
    ],
  },
  {
    appName: '云享商城 Web',
    title: '商品搜索与筛选流程',
    module: '浏览与检索',
    priority: 'P0',
    type: 'FUNCTIONAL',
    source: 'AI',
    expectedResult: '关键词搜索返回匹配商品，筛选条件组合生效',
    tags: ['search', 'regression'],
    steps: [
      step('open_page', '商城首页', '等待首屏加载完成', '首页正常渲染'),
      step('input', '搜索框', '输入关键词「无线耳机」并回车', '展示搜索结果列表'),
      step('click', '价格区间筛选', '选择 100-300 元', '结果按价格区间过滤且数量更新'),
      step('assert', '搜索结果列表', '检查商品名称与价格', '至少展示 1 个匹配商品且无报错'),
    ],
  },
  {
    appName: '云享商城 Web',
    title: '购物车数量角标实时更新',
    module: '交易与支付',
    priority: 'P1',
    type: 'FUNCTIONAL',
    source: 'MANUAL',
    expectedResult: '加入商品后购物车角标数量 +1，刷新页面后保持一致',
    tags: ['cart', 'regression'],
    steps: [
      step('open_page', '商品详情页', '打开任一商品详情', '展示商品信息与加入购物车按钮'),
      step('click', '加入购物车', '点击一次', '提示加入成功'),
      step('assert', '购物车角标', '读取角标数字', '角标由 0 变为 1'),
      step('wait', '页面刷新', '刷新浏览器', '角标仍为 1，状态被持久化'),
    ],
  },
  {
    appName: '云享商城 Web',
    title: '结算页表单必填校验',
    module: '表单校验',
    priority: 'P1',
    type: 'FUNCTIONAL',
    source: 'AI',
    expectedResult: '未填写收货信息时阻止提交并展示字段级错误提示',
    tags: ['checkout', 'form'],
    steps: [
      step('open_page', '结算页', '以已登录用户进入结算页', '展示收货信息与订单商品'),
      step('submit', '提交订单按钮', '保持收货人、手机号为空', '不创建订单'),
      step('assert', '表单错误提示', '读取字段级错误', '收货人与手机号均展示明确错误提示'),
    ],
  },
  {
    appName: '云享商城 Web',
    title: '首页多视口 UI 兼容性检查',
    module: '兼容性',
    priority: 'P1',
    type: 'UI',
    source: 'IMPORTED',
    expectedResult: '1440px 与 390px 视口无横向溢出，核心入口可见',
    tags: ['ui', 'viewport'],
    steps: [
      step('open_page', '商城首页', '在 1440×900 与 390×844 视口打开', '首屏内容渲染完整'),
      step('assert', '页面宽度', '比较 scrollWidth 与 clientWidth', '无横向溢出，按钮不被遮挡'),
    ],
  },
  {
    appName: '云享商城 App',
    title: '冷启动与登录状态恢复',
    module: '核心流程',
    priority: 'P0',
    type: 'FUNCTIONAL',
    source: 'AI',
    expectedResult: '冷启动后已登录用户会话自动恢复，进入首页',
    tags: ['app', 'smoke'],
    steps: [
      step('open_page', 'App 启动页', '冷启动应用', '启动页正常展示，无崩溃'),
      step('assert', '登录态', '检查本地会话令牌', '有效会话自动恢复并进入首页'),
    ],
  },
  {
    appName: '云享商城 App',
    title: '弱网下商品列表加载与重试',
    module: '稳定性',
    priority: 'P1',
    type: 'REGRESSION',
    source: 'AI',
    expectedResult: '弱网超时后展示占位与重试按钮，重试可恢复列表',
    tags: ['app', 'network'],
    steps: [
      step('open_page', '首页商品列表', '限制网络为 2G 并丢包 70%', '展示加载占位符'),
      step('click', '重试按钮', '网络恢复后点击重试', '商品列表成功加载'),
      step('assert', '页面状态', '检查控制台与崩溃日志', '无未捕获异常与 ANR'),
    ],
  },
  {
    appName: '云享商城 App',
    title: '支付确认页金额一致性',
    module: '交易与支付',
    priority: 'P0',
    type: 'FUNCTIONAL',
    source: 'MANUAL',
    expectedResult: '确认页应付金额等于商品明细合计 + 运费 - 优惠',
    tags: ['app', 'payment'],
    steps: [
      step('open_page', '订单确认页', '选择 2 件商品并使用优惠券', '展示商品明细、运费与优惠'),
      step('assert', '应付金额', '核对 ¥299.00 与明细合计', '金额完全一致，无隐藏费用'),
    ],
  },
  {
    appName: '云享会员小程序',
    title: '首次授权隐私弹窗与拒绝后浏览',
    module: '安全与隐私',
    priority: 'P0',
    type: 'SECURITY',
    source: 'AI',
    expectedResult: '首次进入展示信息收集用途说明，拒绝授权仍可浏览商品',
    tags: ['mini', 'privacy'],
    steps: [
      step('open_page', '小程序首页', '首次启动并清除授权记录', '弹出隐私授权说明'),
      step('click', '拒绝授权', '点击拒绝', '关闭弹窗且不强制退出'),
      step('assert', '商品列表', '浏览推荐商品', '未授权状态下仍可浏览核心内容'),
    ],
  },
  {
    appName: '云享会员小程序',
    title: '购物车到结算的登录态校验',
    module: '认证与权限',
    priority: 'P1',
    type: 'FUNCTIONAL',
    source: 'MANUAL',
    expectedResult: '未登录点击结算跳转登录，登录后回到购物车并保留商品',
    tags: ['mini', 'auth'],
    steps: [
      step('open_page', '购物车页', '以未登录状态进入', '展示本地购物车商品'),
      step('click', '去结算按钮', '点击结算', '跳转登录授权页'),
      step('assert', '返回购物车', '完成登录后返回', '购物车商品仍保留并可直接结算'),
    ],
  },
  {
    appName: '云享极速快应用',
    title: '天气卡片在多城市切换时刷新',
    module: '核心流程',
    priority: 'P1',
    type: 'FUNCTIONAL',
    source: 'AI',
    expectedResult: '切换城市后天气数据 1 秒内刷新并持久化选择',
    tags: ['quickapp', 'weather'],
    steps: [
      step('open_page', '快应用首页', '打开天气卡片', '展示当前城市天气与空气质量'),
      step('click', '城市切换', '从上海切换到杭州', '1 秒内刷新为杭州天气'),
      step('assert', '城市持久化', '重启快应用', '默认城市仍为杭州'),
    ],
  },
  {
    appName: '云享极速快应用',
    title: '深色模式对比度与布局',
    module: '兼容性',
    priority: 'P2',
    type: 'UI',
    source: 'MANUAL',
    expectedResult: '深色模式下文本对比度 ≥ 4.5:1，卡片布局无重叠',
    tags: ['quickapp', 'ui'],
    steps: [
      step('open_page', '快应用首页', '切换系统为深色模式', '页面跟随切换深色主题'),
      step('assert', '文本对比度', '抽查标题、正文、按钮', '对比度达标且无元素重叠'),
    ],
  },
  {
    appName: '订单服务 API',
    title: 'GET /api/demo/echo 正常响应与 JSON 断言',
    module: '接口契约',
    priority: 'P0',
    type: 'API',
    source: 'AI',
    expectedResult: '返回 HTTP 200，data.ok 为 true，响应时间 ≤ 1500ms',
    tags: ['api', 'smoke'],
    steps: [
      step(
        'api_request',
        '/api/demo/echo',
        JSON.stringify({
          method: 'GET',
          path: '/api/demo/echo',
          expectedStatus: 200,
          thresholdMs: 1500,
          assertions: [
            { path: 'data.ok', operator: 'eq', value: true },
            { path: 'data.service', operator: 'eq', value: 'order-api' },
          ],
        }),
        'HTTP 200，data.ok=true 且 data.service=order-api',
      ),
    ],
  },
  {
    appName: '订单服务 API',
    title: '订单接口未授权访问拦截',
    module: '认证与权限',
    priority: 'P0',
    type: 'SECURITY',
    source: 'AI',
    expectedResult: '未携带令牌访问订单接口返回 401 且不泄露业务数据',
    tags: ['api', 'security'],
    steps: [
      step(
        'api_request',
        '/api/demo/echo?scenario=unauthorized',
        JSON.stringify({
          method: 'GET',
          path: '/api/demo/echo?scenario=unauthorized',
          expectedStatus: 401,
          assertions: [{ path: 'data.ok', operator: 'exists', value: false }],
        }),
        'HTTP 401，响应不含订单数据',
      ),
    ],
  },
  {
    appName: '订单服务 API',
    title: '订单创建缺参校验',
    module: '异常与边界',
    priority: 'P1',
    type: 'API',
    source: 'AI',
    expectedResult: '缺少商品 ID 或数量非法时返回 400 与明确错误码',
    tags: ['api', 'negative'],
    steps: [
      step(
        'api_request',
        '/api/demo/echo',
        JSON.stringify({
          method: 'POST',
          path: '/api/demo/echo',
          headers: { 'Content-Type': 'application/json' },
          body: { productId: '', quantity: 0 },
          expectedStatus: 400,
          assertions: [{ path: 'error.code', operator: 'eq', value: 'INVALID_ORDER' }],
        }),
        'HTTP 400，error.code=INVALID_ORDER',
      ),
    ],
  },
  {
    appName: '订单服务 API',
    title: '订单查询响应时间基线',
    module: '性能基线',
    priority: 'P1',
    type: 'PERFORMANCE',
    source: 'MANUAL',
    expectedResult: '接口 P95 响应时间 ≤ 1500ms',
    tags: ['api', 'performance'],
    steps: [
      step(
        'api_request',
        '/api/demo/echo',
        JSON.stringify({ method: 'GET', path: '/api/demo/echo', expectedStatus: 200, thresholdMs: 1500 }),
        '响应时间不超过 1500ms',
      ),
    ],
  },
] as const;

export async function loadExampleApps(projectId: string): Promise<Array<{ id: string; name: string; platform: string }>> {
  const appUrl = getEnv().APP_URL.replace(/\/$/, '');
  const created: Array<{ id: string; name: string; platform: string }> = [];
  for (const template of EXAMPLE_APPS) {
    const replace = (value: string | null) => (value ? value.replace('__APP_URL__', appUrl) : null);
    const existing = await prisma.application.findFirst({
      where: { projectId, name: template.name, platform: template.platform },
    });
    const app =
      existing ??
      (await prisma.application.create({
        data: {
          projectId,
          name: template.name,
          platform: template.platform,
          baseUrl: replace(template.baseUrl),
          repository: replace(template.repository),
          packageUrl: replace(template.packageUrl),
          packageName: template.packageName,
          packageSize: template.packageSize,
          requirementText: template.requirementText,
          status: 'READY',
          configJson: JSON.stringify(template.configJson ? JSON.parse(template.configJson) : {}),
        },
      }));
    created.push({ id: app.id, name: app.name, platform: app.platform });
  }
  return created;
}

export async function loadExampleCases(projectId: string): Promise<number> {
  const apps = await prisma.application.findMany({ where: { projectId } });
  const appByName = new Map(apps.map((app) => [app.name, app.id]));
  const baseUrl = getEnv().APP_URL.replace(/\/$/, '');
  let created = 0;
  for (const template of EXAMPLE_CASES) {
    const applicationId = appByName.get(template.appName);
    const existing = await prisma.testCase.findFirst({
      where: { projectId, title: template.title, applicationId },
    });
    if (existing) continue;
    const steps = template.steps.map((item) => ({
      ...item,
      input: item.input.replace('__APP_URL__', baseUrl),
    }));
    await prisma.testCase.create({
      data: {
        projectId,
        applicationId: applicationId ?? null,
        title: template.title,
        module: template.module,
        priority: template.priority,
        type: template.type,
        source: template.source,
        stepsJson: JSON.stringify(steps),
        expectedResult: template.expectedResult,
        tagsJson: JSON.stringify(template.tags),
        status: 'ACTIVE',
      },
    });
    created += 1;
  }
  return created;
}

/** 为新项目一键载入 5 个平台示例应用与 16 条示例用例 */
export async function loadExampleBundle(projectId: string) {
  const apps = await loadExampleApps(projectId);
  const createdCases = await loadExampleCases(projectId);
  return { apps: apps.length, cases: createdCases };
}
