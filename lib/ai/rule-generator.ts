import type { GenerationInput, GeneratedCase, CaseStep } from '@/lib/ai/types';
import { generateCasesFromOpenApi } from '@/lib/ai/openapi';

export const EXAMPLE_REQUIREMENTS: Record<string, string> = {
  WEB: `官网首页需在 2 秒内完成首屏渲染，标题与品牌信息正确展示
导航栏支持进入产品能力、解决方案、定价与文档页面
登录表单校验邮箱格式，错误密码需给出明确提示
未登录用户访问控制台需跳转到登录页
页面在 375px、768px、1440px 宽度下无横向滚动
所有表单控件具备可访问标签与可见焦点状态`,
  API: `创建订单接口 POST /orders 接收商品 ID 与数量，返回订单号与状态
订单金额必须由服务端计算，客户端传入金额不可信
缺少商品 ID 或数量小于 1 时返回 400 与明确错误码
未携带 Authorization 令牌访问订单接口返回 401
订单查询接口 P95 响应时间需低于 800ms
接口响应不得返回数据库连接串、堆栈信息或其他用户敏感数据`,
  APP: `用户可使用邮箱与密码登录移动端应用，错误密码提示明确
首页商品列表支持下拉刷新与分页加载
弱网环境下图片加载失败需展示占位图，不出现崩溃
订单支付前需展示金额与商品明细确认页
应用冷启动时间低于 2.5 秒，无 ANR 与未捕获异常
用户退出登录后本地令牌被清除，返回需要重新认证`,
  MINI_PROGRAM: `首次进入小程序需说明信息收集用途并获取用户授权
商品搜索支持关键词联想，空结果展示明确引导
加入购物车后角标数量实时更新
用户拒绝授权后核心浏览流程仍可正常使用
分享卡片标题与路径正确，可回到对应商品详情
支付前校验登录态，登录过期自动跳转授权页`,
  QUICK_APP: `快应用首页可展示天气与空气质量信息
城市切换后数据在 1 秒内刷新并持久化选择
定位权限被拒绝时允许手动选择城市
负一屏卡片与主应用数据保持一致
页面在深色模式下文字对比度符合可读性要求
退出后再次打开可恢复上次选择的城市`,
};

const DEFAULT_REQUIREMENT = EXAMPLE_REQUIREMENTS.WEB;

function detectModule(line: string): string {
  if (/登录|注册|认证|密码|令牌|授权|权限|越权/.test(line)) return '认证与权限';
  if (/支付|订单|金额|购物车|退款|结算/.test(line)) return '交易与支付';
  if (/搜索|列表|筛选|分页|导航|详情/.test(line)) return '浏览与检索';
  if (/性能|响应|耗时|秒|速度|并发|首屏/.test(line)) return '性能基线';
  if (/兼容|分辨率|视口|设备|深色|模式|响应式/.test(line)) return '兼容性';
  if (/安全|隐私|敏感|脱敏|加密|注入|泄露/.test(line)) return '安全与隐私';
  if (/接口|API|请求|返回|状态码|HTTP|JSON/.test(line)) return '接口契约';
  if (/崩溃|异常|弱网|稳定性|恢复/.test(line)) return '稳定性';
  if (/表单|校验|输入|错误|提示/.test(line)) return '表单校验';
  return '核心流程';
}

function detectType(line: string, module: string): GeneratedCase['type'] {
  if (/接口|API|HTTP|JSON|状态码|请求/.test(line) || module === '接口契约') return 'API';
  if (/性能|响应时间|首屏|启动时间|耗时|P95|秒内|毫秒/.test(line) || module === '性能基线') return 'PERFORMANCE';
  if (/安全|隐私|越权|令牌|敏感|加密|泄露|认证/.test(line)) return 'SECURITY';
  if (/兼容|视口|分辨率|响应式|深色模式|可访问|对比度/.test(line) || module === '兼容性') return 'UI';
  if (/崩溃|异常|弱网|ANR/.test(line) || module === '稳定性') return 'REGRESSION';
  return 'FUNCTIONAL';
}

function detectPriority(line: string): GeneratedCase['priority'] {
  if (/支付|订单|崩溃|ANR|越权|安全|泄露|无法|失败|错误/.test(line)) return 'P0';
  if (/兼容|性能|刷新|分页|提示|占位/.test(line)) return 'P1';
  return 'P2';
}

function cleanTitle(line: string): string {
  const stripped = line.replace(/^[\s\-*•\d.、)）]+/, '').replace(/[。；;]+$/, '').trim();
  return stripped.length > 48 ? `${stripped.slice(0, 46)}…` : stripped;
}

function stepsForRequirement(line: string, module: string, type: GeneratedCase['type']): CaseStep[] {
  if (type === 'API') {
    const methodMatch = line.match(/(GET|POST|PUT|PATCH|DELETE)\s+(\/[A-Za-z0-9_\-/{}.]+)/i);
    const method = (methodMatch?.[1] || 'GET').toUpperCase();
    const path = methodMatch?.[2] || '/api/demo/echo';
    const expectsError = /401|400|403|错误|缺少|不可信|拒绝|未携带/.test(line);
    return [
      {
        action: 'api_request',
        target: path,
        input: JSON.stringify({
          method,
          path,
          expectedStatus: /401/.test(line) ? 401 : /400/.test(line) ? 400 : 200,
          assertions: expectsError ? [] : [{ path: 'data', operator: 'exists', value: true }],
        }),
        expected: `接口按需求返回预期状态码：${cleanTitle(line)}`,
      },
      {
        action: 'assert',
        target: '响应结果',
        input: '核对状态码与 JSON 字段',
        expected: cleanTitle(line),
      },
    ];
  }
  if (module === '性能基线') {
    return [
      { action: 'web_visit', target: '被测应用首页', input: '冷启动并记录首屏指标', expected: '满足需求中的耗时阈值' },
      { action: 'assert', target: '性能指标', input: '采集 FCP / load / P95', expected: cleanTitle(line) },
    ];
  }
  if (module === '兼容性') {
    return [
      { action: 'open_page', target: '核心页面', input: '视口 375 / 768 / 1440', expected: '布局无溢出、核心入口可见' },
      { action: 'assert', target: '页面布局', input: '检查横向滚动与对比度', expected: cleanTitle(line) },
    ];
  }
  if (module === '认证与权限') {
    return [
      { action: 'open_page', target: '登录页 / 受保护页面', input: '使用未登录或错误凭证访问', expected: '拦截并给出明确提示' },
      { action: 'input', target: '凭证表单', input: '错误密码与非法邮箱', expected: '表单校验提示明确，不泄露账号是否存在' },
      { action: 'assert', target: '访问控制', input: '观察跳转与接口响应', expected: cleanTitle(line) },
    ];
  }
  if (module === '安全与隐私') {
    return [
      { action: 'open_page', target: '核心页面与接口', input: '以普通用户身份访问', expected: '不暴露敏感字段与内部信息' },
      { action: 'api_request', target: '/api/demo/echo', input: JSON.stringify({ method: 'GET', path: '/api/demo/echo', expectedStatus: 200, securityCheck: true }), expected: '响应头与响应体无敏感信息' },
      { action: 'assert', target: '隐私检查', input: '核对日志与响应', expected: cleanTitle(line) },
    ];
  }
  if (module === '稳定性') {
    return [
      { action: 'open_page', target: '核心流程页面', input: '模拟弱网 / 切后台 / 恢复', expected: '无崩溃、无 ANR' },
      { action: 'assert', target: '异常处理', input: '检查占位图与重试入口', expected: cleanTitle(line) },
    ];
  }
  return [
    { action: 'open_page', target: '被测应用入口', input: '准备测试账号与基础数据', expected: '页面正常加载，核心入口可见' },
    { action: 'click', target: module === '核心流程' ? '相关功能入口' : module, input: '进入目标功能', expected: '进入正确页面且状态完整' },
    { action: 'input', target: '业务表单 / 交互控件', input: '有效数据与边界数据', expected: '输入被正确接收并校验' },
    { action: 'submit', target: '提交 / 确认按钮', input: '触发业务动作', expected: '提交成功且无控制台错误' },
    { action: 'assert', target: '结果反馈', input: '核对页面状态与提示', expected: cleanTitle(line) },
  ];
}

function supplementalCases(input: GenerationInput): GeneratedCase[] {
  const appName = input.appName || '被测应用';
  const isApi = input.appPlatform === 'API' || /api|接口/i.test(`${appName} ${input.content}`);
  const base: GeneratedCase[] = [
    {
      title: `${appName} · 核心入口可达性与标题校验`,
      module: '核心流程',
      priority: 'P0',
      type: 'FUNCTIONAL',
      steps: [
        { action: 'web_visit', target: input.baseUrl || '应用入口', input: '打开已配置的测试地址', expected: '页面成功加载且标题非空' },
        { action: 'assert', target: '页面标题', input: '读取 document.title', expected: '标题包含应用或品牌名称' },
      ],
      expectedResult: '核心入口可访问，标题与基础内容正确',
      tags: ['ai', 'smoke'],
    },
    {
      title: `${appName} · 异常输入与错误提示`,
      module: '异常与边界',
      priority: 'P1',
      type: 'FUNCTIONAL',
      steps: [
        { action: 'open_page', target: '核心表单', input: '输入空值、超长文本与非法格式', expected: '前端拦截并给出明确错误提示' },
        { action: 'assert', target: '错误提示', input: '观察提示文案与提交按钮状态', expected: '不出现 5xx、白屏或未捕获异常' },
      ],
      expectedResult: '异常输入被安全处理且提示可理解',
      tags: ['ai', 'negative'],
    },
    {
      title: `${appName} · 首屏与交互性能基线`,
      module: '性能基线',
      priority: 'P1',
      type: 'PERFORMANCE',
      steps: [
        { action: 'web_visit', target: input.baseUrl || '应用入口', input: '采集 DOMContentLoaded 与 load 耗时', expected: '首屏加载 ≤ 3000ms' },
        { action: 'assert', target: '性能指标', input: '检查长任务与控制台错误', expected: '无阻断渲染的错误' },
      ],
      expectedResult: '首屏加载与交互响应当满足基线阈值',
      tags: ['ai', 'performance'],
    },
    {
      title: `${appName} · 多视口 UI 兼容性`,
      module: '兼容性',
      priority: 'P1',
      type: 'UI',
      steps: [
        { action: 'open_page', target: '核心页面', input: '分别在 375px、768px、1440px 视口打开', expected: '无横向溢出，首屏信息不遮挡' },
        { action: 'assert', target: '布局与对比度', input: '检查按钮可点击、文本可读', expected: '布局与可访问性满足要求' },
      ],
      expectedResult: '多端视口下布局稳定可用',
      tags: ['ai', 'ui'],
    },
    {
      title: `${appName} · 安全响应头与隐私检查`,
      module: '安全与隐私',
      priority: 'P1',
      type: 'SECURITY',
      steps: [
        { action: 'web_visit', target: input.baseUrl || '应用入口', input: '采集 HTTP 响应头与 Cookie 标志', expected: '启用 HTTPS 或安全响应头，无敏感信息泄露' },
        { action: 'assert', target: '响应头', input: '检查 CSP/HSTS/X-Frame-Options 与 Server 信息', expected: '不暴露敏感技术栈与堆栈' },
      ],
      expectedResult: '基础安全与隐私基线达标',
      tags: ['ai', 'security'],
    },
    {
      title: `${appName} · ${isApi ? '核心接口状态码与响应时间' : '页面入口 HTTP 可用性'}`,
      module: '接口契约',
      priority: 'P0',
      type: 'API',
      steps: [
        {
          action: 'api_request',
          target: isApi ? '/api/demo/echo' : '/',
          input: JSON.stringify({
            method: 'GET',
            path: isApi ? '/api/demo/echo' : '/',
            expectedStatus: 200,
            assertions: isApi ? [{ path: 'data.ok', operator: 'eq', value: true }] : [],
            thresholdMs: 1500,
          }),
          expected: '接口返回 200，JSON 断言通过，响应时间 ≤ 1500ms',
        },
      ],
      expectedResult: '接口状态码、响应时间与 JSON 断言均通过',
      tags: ['ai', 'api'],
    },
  ];
  return base;
}

export function generateCasesFromRequirement(input: GenerationInput): GeneratedCase[] {
  const content = (input.content || '').trim();
  const sourceText = content || DEFAULT_REQUIREMENT;
  const appName = input.appName || '被测应用';
  const lines = sourceText
    .split(/\r?\n|[。；;]/)
    .map((line) => line.trim())
    .filter((line) => line.length >= 6);
  const uniqueLines = Array.from(new Set(lines)).slice(0, 8);
  const cases: GeneratedCase[] = [];
  const seen = new Set<string>();

  for (const line of uniqueLines) {
    const moduleName = detectModule(line);
    const type = detectType(line, moduleName);
    const title = `${appName} · ${cleanTitle(line)}`.slice(0, 110);
    if (seen.has(title)) continue;
    seen.add(title);
    cases.push({
      title,
      module: moduleName,
      priority: detectPriority(line),
      type,
      steps: stepsForRequirement(line, moduleName, type),
      expectedResult: `满足需求：${cleanTitle(line)}`,
      tags: ['ai', 'requirement'],
    });
  }

  const supplements = supplementalCases({ ...input, content: sourceText });
  for (const item of supplements) {
    if (cases.length >= 8) break;
    if (!seen.has(item.title)) {
      cases.push(item);
      seen.add(item.title);
    }
  }
  while (cases.length < 5) {
    const item = supplements.find((candidate) => !seen.has(candidate.title));
    if (!item) break;
    cases.push(item);
    seen.add(item.title);
  }
  return cases;
}

export function generateCasesFromUrl(input: GenerationInput): GeneratedCase[] {
  const appName = input.appName || 'Web 应用';
  const url = input.content.trim() || input.baseUrl || 'http://localhost:3000';
  let pathName = '/';
  try {
    pathName = new URL(url).pathname || '/';
  } catch {
    // keep default
  }
  const base = supplementalCases({ ...input, appPlatform: 'WEB', baseUrl: url });
  const specific: GeneratedCase[] = [
    {
      title: `${appName} 页面 ${pathName} 可达性与标题检查`,
      module: '核心流程',
      priority: 'P0',
      type: 'FUNCTIONAL',
      steps: [
        { action: 'web_visit', target: url, input: '打开目标 URL', expected: 'HTTP 2xx/3xx，标题非空' },
        { action: 'assert', target: 'document.title', input: '读取页面标题', expected: '标题包含品牌或页面语义' },
      ],
      expectedResult: '页面可访问、标题有效且无阻断错误',
      tags: ['ai', 'url', 'smoke'],
    },
    {
      title: `${appName} 页面 ${pathName} 控制台错误与资源检查`,
      module: '稳定性',
      priority: 'P0',
      type: 'FUNCTIONAL',
      steps: [
        { action: 'web_visit', target: url, input: '监听 console.error 与 pageerror', expected: '无控制台错误与未捕获异常' },
        { action: 'assert', target: '资源加载', input: '检查 statustext 与失败请求', expected: '关键资源加载成功' },
      ],
      expectedResult: '页面运行期间无阻断性错误',
      tags: ['ai', 'url', 'console'],
    },
    {
      title: `${appName} 页面 ${pathName} 多视口渲染兼容`,
      module: '兼容性',
      priority: 'P1',
      type: 'UI',
      steps: [
        { action: 'open_page', target: url, input: '在 1440px 与 390px 视口渲染', expected: '视口内无横向溢出、标题可见' },
        { action: 'assert', target: '页面宽度', input: '比对 scrollWidth 与 clientWidth', expected: 'scrollWidth ≤ clientWidth + 2' },
      ],
      expectedResult: '桌面与移动视口均能正常渲染',
      tags: ['ai', 'url', 'ui'],
    },
  ];
  const seen = new Set<string>();
  return [...specific, ...base]
    .filter((item) => {
      if (seen.has(item.title)) return false;
      seen.add(item.title);
      return true;
    })
    .slice(0, 8);
}

export function generateRuleBasedCases(input: GenerationInput): GeneratedCase[] {
  if (input.sourceType === 'OPENAPI') {
    return generateCasesFromOpenApi(input.content);
  }
  if (input.sourceType === 'URL') {
    return generateCasesFromUrl(input);
  }
  if (input.sourceType === 'EXAMPLE') {
    const platform = input.appPlatform || 'WEB';
    const text = EXAMPLE_REQUIREMENTS[platform] || EXAMPLE_REQUIREMENTS.WEB;
    return generateCasesFromRequirement({ ...input, content: text });
  }
  return generateCasesFromRequirement(input);
}
