export interface PlanLimits {
  projects: number;
  members: number;
  apps: number;
  cases: number;
  tasksPerMonth: number;
  aiPerMonth: number;
  apiRunsPerDay: number;
}

export interface DefaultPlan {
  code: string;
  name: string;
  description: string;
  priceMonthly: number;
  priceYearly: number;
  currency: string;
  trialDays: number;
  isPublic: boolean;
  isActive: boolean;
  highlight: boolean;
  sortOrder: number;
  features: string[];
  limits: PlanLimits;
}

export const UNLIMITED = -1;

export const DEFAULT_PLANS: DefaultPlan[] = [
  {
    code: 'FREE',
    name: '免费版',
    description: '适合个人与小团队验证 AI 测试闭环，注册即用。',
    priceMonthly: 0,
    priceYearly: 0,
    currency: 'CNY',
    trialDays: 0,
    isPublic: true,
    isActive: true,
    highlight: false,
    sortOrder: 1,
    features: [
      '最多 2 个项目 / 3 名成员 / 5 个应用',
      '50 条用例、每月 20 次任务与 20 条 AI 用例',
      'Web / API 真实检查 + 其他平台模拟执行',
      '五类质量报告、HTML / JSON 导出与只读分享',
      '缺陷闭环、通知 Webhook 与 CI 质量门禁',
    ],
    limits: { projects: 2, members: 3, apps: 5, cases: 50, tasksPerMonth: 20, aiPerMonth: 20, apiRunsPerDay: 500 },
  },
  {
    code: 'TEAM',
    name: '团队版',
    description: '面向持续集成的测试团队，更多项目、并发任务与 AI 额度。',
    priceMonthly: 299,
    priceYearly: 2990,
    currency: 'CNY',
    trialDays: 14,
    isPublic: true,
    isActive: true,
    highlight: true,
    sortOrder: 2,
    features: [
      '最多 10 个项目 / 10 名成员 / 30 个应用',
      '500 条用例、每月 500 次任务与 300 条 AI 用例',
      '团队级角色权限与操作审计',
      '工单 SLA：紧急 30 分钟首次响应',
      '邮件通知与发票申请',
    ],
    limits: { projects: 10, members: 10, apps: 30, cases: 500, tasksPerMonth: 500, aiPerMonth: 300, apiRunsPerDay: 5000 },
  },
  {
    code: 'BUSINESS',
    name: '商业版',
    description: '适合多团队协作与大规模回归测试，提供更高配额与优先支持。',
    priceMonthly: 999,
    priceYearly: 9990,
    currency: 'CNY',
    trialDays: 14,
    isPublic: true,
    isActive: true,
    highlight: false,
    sortOrder: 3,
    features: [
      '最多 50 个项目 / 50 名成员 / 150 个应用',
      '5000 条用例、每月 3000 次任务与 2000 条 AI 用例',
      '高优先级工单与 SLA 保障',
      '独立发票与采购合同支持',
      '专属客服与数据导出协助',
    ],
    limits: { projects: 50, members: 50, apps: 150, cases: 5000, tasksPerMonth: 3000, aiPerMonth: 2000, apiRunsPerDay: 30000 },
  },
  {
    code: 'ENTERPRISE',
    name: '企业版',
    description: '面向私有化部署、真实设备集群与定制 SLA 的大型客户，联系销售获取报价。',
    priceMonthly: 0,
    priceYearly: 0,
    currency: 'CNY',
    trialDays: 30,
    isPublic: true,
    isActive: true,
    highlight: false,
    sortOrder: 4,
    features: [
      '不限项目 / 成员 / 应用 / 用例数量',
      '不限月任务数与 AI 用例数',
      '私有化部署方案与专属实施支持',
      '定制 SLA、数据处理协议与安全评审',
      '真实 Appium / 小程序 / 云真机适配评估',
    ],
    limits: { projects: UNLIMITED, members: UNLIMITED, apps: UNLIMITED, cases: UNLIMITED, tasksPerMonth: UNLIMITED, aiPerMonth: UNLIMITED, apiRunsPerDay: UNLIMITED },
  },
];

export const DEFAULT_FREE_LIMITS: PlanLimits = DEFAULT_PLANS[0].limits;

export const QUOTA_LABELS: Record<keyof PlanLimits, string> = {
  projects: '项目数',
  members: '成员数',
  apps: '应用数',
  cases: '用例数',
  tasksPerMonth: '本月任务数',
  aiPerMonth: '本月 AI 用例额度',
  apiRunsPerDay: '每日接口检查次数',
};

export function parseLimits(json: string | null | undefined): PlanLimits {
  try {
    const raw = JSON.parse(json || '{}') as Partial<PlanLimits>;
    return {
      projects: typeof raw.projects === 'number' ? raw.projects : DEFAULT_FREE_LIMITS.projects,
      members: typeof raw.members === 'number' ? raw.members : DEFAULT_FREE_LIMITS.members,
      apps: typeof raw.apps === 'number' ? raw.apps : DEFAULT_FREE_LIMITS.apps,
      cases: typeof raw.cases === 'number' ? raw.cases : DEFAULT_FREE_LIMITS.cases,
      tasksPerMonth: typeof raw.tasksPerMonth === 'number' ? raw.tasksPerMonth : DEFAULT_FREE_LIMITS.tasksPerMonth,
      aiPerMonth: typeof raw.aiPerMonth === 'number' ? raw.aiPerMonth : DEFAULT_FREE_LIMITS.aiPerMonth,
      apiRunsPerDay: typeof raw.apiRunsPerDay === 'number' ? raw.apiRunsPerDay : DEFAULT_FREE_LIMITS.apiRunsPerDay,
    };
  } catch {
    return { ...DEFAULT_FREE_LIMITS };
  }
}

export function formatLimit(value: number) {
  return value < 0 ? '不限' : String(value);
}
