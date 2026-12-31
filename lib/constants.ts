export const ROLES = ['OWNER', 'ADMIN', 'TESTER', 'VIEWER'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<string, string> = {
  OWNER: '所有者',
  ADMIN: '管理员',
  TESTER: '测试负责人',
  VIEWER: '只读成员',
};

export const PLATFORMS = ['WEB', 'APP', 'MINI_PROGRAM', 'QUICK_APP', 'API'] as const;
export type Platform = (typeof PLATFORMS)[number];

export const PLATFORM_LABELS: Record<string, string> = {
  WEB: 'Web 网站',
  APP: '移动 APP',
  MINI_PROGRAM: '小程序',
  QUICK_APP: '快应用',
  API: 'API 接口',
};

export const PLATFORM_SHORT: Record<string, string> = {
  WEB: 'WEB',
  APP: 'APP',
  MINI_PROGRAM: '小程序',
  QUICK_APP: '快应用',
  API: 'API',
};

export const TEST_TYPES = [
  'FUNCTIONAL',
  'PERFORMANCE',
  'UI_COMPATIBILITY',
  'API',
  'SECURITY_PRIVACY',
] as const;
export type TestType = (typeof TEST_TYPES)[number];

export const TEST_TYPE_LABELS: Record<string, string> = {
  FUNCTIONAL: '功能测试',
  PERFORMANCE: '性能稳定性',
  UI_COMPATIBILITY: 'UI 兼容性',
  API: '接口测试',
  SECURITY_PRIVACY: '安全隐私',
};

export const TEST_TYPE_DESCRIPTIONS: Record<string, string> = {
  FUNCTIONAL: '核心链路、表单校验、状态流转',
  PERFORMANCE: '首屏耗时、响应时间、稳定性',
  UI_COMPATIBILITY: '多视口、多设备、多端渲染',
  API: '状态码、响应时间、JSON 断言',
  SECURITY_PRIVACY: '传输安全、响应头、敏感信息与权限',
};

export const CATEGORY_WEIGHTS: Record<string, number> = {
  FUNCTIONAL: 0.3,
  PERFORMANCE: 0.2,
  UI_COMPATIBILITY: 0.15,
  API: 0.2,
  SECURITY_PRIVACY: 0.15,
};

export const EXECUTION_MODES = ['AI_AUTONOMOUS', 'SCRIPT', 'HYBRID'] as const;
export type ExecutionMode = (typeof EXECUTION_MODES)[number];

export const EXECUTION_MODE_LABELS: Record<string, string> = {
  AI_AUTONOMOUS: 'AI 自主执行',
  SCRIPT: '脚本执行',
  HYBRID: '混合执行',
};

export const CASE_PRIORITIES = ['P0', 'P1', 'P2'] as const;
export const PRIORITY_LABELS: Record<string, string> = { P0: 'P0 紧急', P1: 'P1 重要', P2: 'P2 一般' };

export const CASE_SOURCES: Record<string, string> = {
  AI: 'AI 生成',
  MANUAL: '手工创建',
  IMPORTED: '批量导入',
};

export const CASE_TYPES = ['FUNCTIONAL', 'API', 'UI', 'PERFORMANCE', 'SECURITY', 'REGRESSION'] as const;

export const TASK_STATUSES = ['DRAFT', 'QUEUED', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED'] as const;
export const TASK_STATUS_LABELS: Record<string, string> = {
  DRAFT: '定时草稿',
  QUEUED: '排队中',
  RUNNING: '运行中',
  COMPLETED: '已完成',
  FAILED: '执行失败',
  CANCELLED: '已取消',
};

export const RESULT_STATUS_LABELS: Record<string, string> = {
  PASSED: '通过',
  FAILED: '失败',
  SKIPPED: '跳过',
};

export const DEFECT_STATUSES = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED', 'REOPENED'] as const;
export const DEFECT_STATUS_LABELS: Record<string, string> = {
  OPEN: '待处理',
  IN_PROGRESS: '处理中',
  RESOLVED: '已解决',
  CLOSED: '已关闭',
  REOPENED: '重新打开',
};

export const CLOSED_DEFECT_STATUSES = ['CLOSED', 'RESOLVED'];

export const DEFECT_SEVERITIES = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as const;
export const SEVERITY_LABELS: Record<string, string> = {
  CRITICAL: '致命',
  HIGH: '严重',
  MEDIUM: '一般',
  LOW: '轻微',
};

export const INTEGRATION_TYPES = [
  'WEBHOOK',
  'LARK',
  'DINGTALK',
  'WECOM',
  'SLACK',
  'JIRA',
  'LINEAR',
] as const;
export type IntegrationType = (typeof INTEGRATION_TYPES)[number];

export const INTEGRATION_LABELS: Record<string, string> = {
  WEBHOOK: '通用 Webhook',
  LARK: '飞书机器人',
  DINGTALK: '钉钉机器人',
  WECOM: '企业微信机器人',
  SLACK: 'Slack Webhook',
  JIRA: 'Jira',
  LINEAR: 'Linear',
};

export const NOTIFICATION_EVENTS = [
  'task.completed',
  'task.failed',
  'defect.created',
  'defect.assigned',
  'report.ready',
] as const;

export const NOTIFICATION_EVENT_LABELS: Record<string, string> = {
  'task.completed': '任务完成',
  'task.failed': '任务失败',
  'defect.created': '缺陷创建',
  'defect.assigned': '缺陷指派',
  'report.ready': '报告生成',
};

export const ENVIRONMENTS = [
  { value: 'Staging / 预发环境', browser: 'Chrome' },
  { value: 'Production / 生产只读巡检', browser: 'Chrome' },
  { value: 'Local / 本地演示', browser: 'Chrome' },
  { value: 'iOS 17 模拟设备', browser: 'Safari' },
  { value: 'Android 14 模拟设备', browser: 'Chrome Mobile' },
];

export const BROWSERS = ['Chrome', 'Edge', 'Safari', 'Firefox', 'Chrome Mobile'];
