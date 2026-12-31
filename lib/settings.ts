import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { encryptJson, decryptJson } from '@/lib/security/crypto';

export const generalSchema = z.object({
  siteName: z.string().max(80).default('TestPilot AI'),
  siteTagline: z.string().max(160).default('多端 AI 测试与质量闭环平台'),
  companyName: z.string().max(160).default(''),
  companyAddress: z.string().max(240).default(''),
  supportEmail: z.string().max(191).default(''),
  salesEmail: z.string().max(191).default(''),
  servicePhone: z.string().max(40).default(''),
  serviceHours: z.string().max(120).default('工作日 9:00–18:00（北京时间）'),
  icpNumber: z.string().max(80).default(''),
  policeRecordNumber: z.string().max(80).default(''),
  policeRecordUrl: z.string().max(240).default(''),
  footerNote: z.string().max(300).default(''),
  announcement: z.string().max(300).default(''),
  maintenanceNotice: z.string().max(300).default(''),
});

export const authSchema = z.object({
  registrationEnabled: z.boolean().default(true),
  emailVerificationRequired: z.boolean().default(false),
  passwordMinLength: z.coerce.number().int().min(8).max(32).default(8),
  sessionTtlDays: z.coerce.number().int().min(1).max(30).default(7),
  allowDemoAccounts: z.boolean().default(true),
  termsRequireReaccept: z.boolean().default(false),
});

export const analyticsSchema = z.object({
  enabled: z.boolean().default(false),
  consentRequired: z.boolean().default(true),
  ga4Id: z.string().max(60).default(''),
  baiduId: z.string().max(60).default(''),
  customHeadHtml: z.string().max(6000).default(''),
  customBodyHtml: z.string().max(6000).default(''),
});

export const emailSchema = z.object({
  enabled: z.boolean().default(false),
  provider: z.enum(['log', 'smtp', 'resend']).default('log'),
  fromName: z.string().max(100).default('TestPilot AI'),
  fromEmail: z.string().max(191).default(''),
  replyTo: z.string().max(191).default(''),
  smtpHost: z.string().max(200).default(''),
  smtpPort: z.coerce.number().int().min(1).max(65535).default(587),
  smtpSecure: z.boolean().default(false),
  smtpUser: z.string().max(200).default(''),
  smtpPass: z.string().max(300).default(''),
  resendApiKey: z.string().max(300).default(''),
});

export const billingSchema = z.object({
  currency: z.string().max(10).default('CNY'),
  defaultPlanCode: z.string().max(40).default('FREE'),
  trialDays: z.coerce.number().int().min(0).max(365).default(14),
  onlinePaymentEnabled: z.boolean().default(false),
  paymentProvider: z.enum(['manual', 'alipay', 'wechat', 'stripe']).default('manual'),
  paymentInstructions: z
    .string()
    .max(2000)
    .default('请选择套餐后生成订单，通过对公转账完成付款，并在订单备注或「提交支付凭证」中填写转账流水号，财务确认后套餐自动生效。'),
  bankAccountName: z.string().max(120).default(''),
  bankName: z.string().max(120).default(''),
  bankAccountNo: z.string().max(80).default(''),
  invoiceEmail: z.string().max(191).default(''),
  invoiceNote: z.string().max(600).default('电子发票将在订单确认后 5 个工作日内发送至发票邮箱。'),
  gracePeriodDays: z.coerce.number().int().min(0).max(60).default(7),
});

export const slaSchema = z.object({
  availabilityTarget: z.string().max(20).default('99.9%'),
  supportHours: z.string().max(120).default('工作日 9:00–18:00（北京时间）'),
  urgentResponseMinutes: z.coerce.number().int().min(1).max(4320).default(30),
  highResponseMinutes: z.coerce.number().int().min(1).max(10080).default(120),
  normalResponseMinutes: z.coerce.number().int().min(1).max(43200).default(480),
  lowResponseMinutes: z.coerce.number().int().min(1).max(100800).default(1440),
  urgentResolveMinutes: z.coerce.number().int().min(1).max(43200).default(240),
  highResolveMinutes: z.coerce.number().int().min(1).max(100800).default(1440),
  normalResolveMinutes: z.coerce.number().int().min(1).max(100800).default(4320),
  lowResolveMinutes: z.coerce.number().int().min(1).max(100800).default(10080),
  statusPageEnabled: z.boolean().default(true),
  policyNote: z
    .string()
    .max(1000)
    .default('本 SLA 适用于平台云端服务可用性；因不可抗力、第三方云厂商故障、客户自身网络或被测目标异常导致的不可用不计入。'),
});

export const aiSchema = z.object({
  enabled: z.boolean().default(true),
  baseUrl: z.string().max(300).default('https://api.openai.com/v1'),
  model: z.string().max(100).default('gpt-4o-mini'),
  apiKey: z.string().max(300).default(''),
  fallbackToRule: z.boolean().default(true),
});

export const opsSchema = z.object({
  maintenanceMode: z.boolean().default(false),
  maintenanceMessage: z.string().max(600).default('系统正在维护升级，请稍后重试；如有紧急问题请通过客服工单联系我们。'),
  maxUploadMb: z.coerce.number().int().min(1).max(2048).default(200),
  queueConcurrency: z.coerce.number().int().min(1).max(20).default(2),
  adminAlertEmail: z.string().max(191).default(''),
  backupNote: z.string().max(600).default('建议每日全量备份 MySQL，并保留至少 14 天；备份脚本见 scripts/backup-mysql.sh。'),
  analyticsProvider: z.string().max(60).default(''),
});

export type GeneralSettings = z.infer<typeof generalSchema>;
export type AuthSettings = z.infer<typeof authSchema>;
export type AnalyticsSettings = z.infer<typeof analyticsSchema>;
export type EmailSettings = z.infer<typeof emailSchema>;
export type BillingSettings = z.infer<typeof billingSchema>;
export type SlaSettings = z.infer<typeof slaSchema>;
export type AiSettings = z.infer<typeof aiSchema>;
export type OpsSettings = z.infer<typeof opsSchema>;

export const SETTINGS_CATEGORIES = {
  general: { label: '站点与备案信息', description: '站点名称、联系方式、ICP/公安备案与页脚文案', schema: generalSchema },
  auth: { label: '注册与登录', description: '注册开关、邮箱验证、密码策略与演示账号', schema: authSchema },
  analytics: { label: '统计代码', description: 'GA4、百度统计与自定义 head/body 脚本', schema: analyticsSchema },
  email: { label: '邮件服务', description: 'SMTP / Resend 邮件推送与发信身份', schema: emailSchema },
  billing: { label: '计费与支付', description: '默认套餐、试用期、收款信息与发票说明', schema: billingSchema },
  sla: { label: 'SLA 与服务等级', description: '可用性目标、工单响应/解决时限与状态页', schema: slaSchema },
  ai: { label: 'AI 模型', description: 'OpenAI 兼容模型接入与回退策略', schema: aiSchema },
  ops: { label: '运维与安全', description: '维护模式、上传限制、队列并发与备份提示', schema: opsSchema },
} as const;

export type SettingsCategory = keyof typeof SETTINGS_CATEGORIES;
export type SettingsMap = {
  general: GeneralSettings;
  auth: AuthSettings;
  analytics: AnalyticsSettings;
  email: EmailSettings;
  billing: BillingSettings;
  sla: SlaSettings;
  ai: AiSettings;
  ops: OpsSettings;
};

export const SECRET_FIELDS: Partial<Record<SettingsCategory, string[]>> = {
  email: ['smtpPass', 'resendApiKey'],
  ai: ['apiKey'],
};

export const SECRET_MASK = '••••••••';

function categorySchema<C extends SettingsCategory>(category: C) {
  return SETTINGS_CATEGORIES[category].schema;
}

export function defaultSettings<C extends SettingsCategory>(category: C): SettingsMap[C] {
  return categorySchema(category).parse({}) as SettingsMap[C];
}

function settingKey(category: string) {
  return `category:${category}`;
}

function decryptStoredSecrets(category: SettingsCategory, raw: Record<string, unknown>) {
  const result: Record<string, unknown> = { ...raw };
  for (const field of SECRET_FIELDS[category] || []) {
    const value = result[field];
    if (typeof value === 'string' && value.startsWith('v1.')) {
      const decrypted = decryptJson<{ value?: string }>(value, `settings:${category}:${field}`);
      result[field] = decrypted.value || '';
    }
  }
  return result;
}

function encryptSecrets(category: SettingsCategory, data: Record<string, unknown>) {
  const result: Record<string, unknown> = { ...data };
  for (const field of SECRET_FIELDS[category] || []) {
    const value = result[field];
    if (typeof value === 'string' && value) {
      result[field] = encryptJson({ value }, `settings:${category}:${field}`);
    } else {
      result[field] = '';
    }
  }
  return result;
}

export async function getCategorySettings<C extends SettingsCategory>(category: C): Promise<SettingsMap[C]> {
  const fallback = defaultSettings(category) as Record<string, unknown>;
  try {
    const row = await prisma.systemSetting.findUnique({ where: { key: settingKey(category) } });
    if (!row) return fallback as SettingsMap[C];
    const raw = JSON.parse(row.valueJson) as Record<string, unknown>;
    const merged = { ...fallback, ...decryptStoredSecrets(category, raw) };
    const parsed = categorySchema(category).safeParse(merged);
    return (parsed.success ? parsed.data : fallback) as SettingsMap[C];
  } catch {
    return fallback as SettingsMap[C];
  }
}

export async function getAllSettings(): Promise<SettingsMap> {
  const entries = await Promise.all(
    (Object.keys(SETTINGS_CATEGORIES) as SettingsCategory[]).map(async (category) => [category, await getCategorySettings(category)] as const),
  );
  return Object.fromEntries(entries) as SettingsMap;
}

/** 后台列表视图：密钥脱敏，并标记是否已配置 */
export async function getCategorySettingsForAdmin<C extends SettingsCategory>(category: C) {
  const plain = await getCategorySettings(category) as Record<string, unknown>;
  const view: Record<string, unknown> = { ...plain };
  const secretConfigured: Record<string, boolean> = {};
  for (const field of SECRET_FIELDS[category] || []) {
    const value = String(plain[field] ?? '');
    secretConfigured[field] = Boolean(value);
    view[field] = value ? SECRET_MASK : '';
  }
  return {
    category,
    label: SETTINGS_CATEGORIES[category].label,
    description: SETTINGS_CATEGORIES[category].description,
    values: view,
    secretConfigured,
  };
}

export async function updateCategorySettings<C extends SettingsCategory>(
  category: C,
  patch: Record<string, unknown>,
  updatedBy?: string,
): Promise<SettingsMap[C]> {
  const current = await getCategorySettings(category) as Record<string, unknown>;
  const next: Record<string, unknown> = { ...current };
  for (const [key, value] of Object.entries(patch || {})) {
    if (!(key in categorySchema(category).shape)) continue;
    if (value === undefined) continue;
    const isSecret = ((SECRET_FIELDS[category] || []) as readonly string[]).includes(key);
    if (isSecret) {
      // 留空或回传掩码：保持原密钥不变
      if (value === SECRET_MASK || value === '') continue;
      next[key] = value;
      continue;
    }
    next[key] = value === null ? '' : value;
  }
  const parsed = categorySchema(category).parse(next);
  const toStore = encryptSecrets(category, parsed as Record<string, unknown>);
  await prisma.systemSetting.upsert({
    where: { key: settingKey(category) },
    create: {
      key: settingKey(category),
      valueJson: JSON.stringify(toStore),
      category,
      updatedBy: updatedBy || null,
    },
    update: {
      valueJson: JSON.stringify(toStore),
      updatedBy: updatedBy || null,
    },
  });
  return parsed as SettingsMap[C];
}

export interface PublicSiteConfig {
  siteName: string;
  siteTagline: string;
  companyName: string;
  companyAddress: string;
  supportEmail: string;
  salesEmail: string;
  servicePhone: string;
  serviceHours: string;
  icpNumber: string;
  policeRecordNumber: string;
  policeRecordUrl: string;
  footerNote: string;
  announcement: string;
  maintenanceNotice: string;
  registrationEnabled: boolean;
  emailVerificationRequired: boolean;
  analytics: {
    enabled: boolean;
    consentRequired: boolean;
    ga4Id: string;
    baiduId: string;
    customHeadHtml: string;
    customBodyHtml: string;
  };
  cookieConsent: {
    enabled: boolean;
    title: string;
    description: string;
    acceptAllText: string;
    rejectNonEssentialText: string;
  };
  termsVersion: string;
  privacyVersion: string;
  statusPageEnabled: boolean;
  maintenanceMode: boolean;
}

export async function getPublicSiteConfig(): Promise<PublicSiteConfig> {
  const [general, auth, analytics, sla, ops, legal] = await Promise.all([
    getCategorySettings('general'),
    getCategorySettings('auth'),
    getCategorySettings('analytics'),
    getCategorySettings('sla'),
    getCategorySettings('ops'),
    prisma.legalDocument.findMany({ where: { slug: { in: ['terms', 'privacy'] } }, select: { slug: true, version: true } }).catch(() => []),
  ]);
  const version = (slug: string) => legal.find((item) => item.slug === slug)?.version || '1.0';
  return {
    siteName: general.siteName,
    siteTagline: general.siteTagline,
    companyName: general.companyName,
    companyAddress: general.companyAddress,
    supportEmail: general.supportEmail,
    salesEmail: general.salesEmail,
    servicePhone: general.servicePhone,
    serviceHours: general.serviceHours,
    icpNumber: general.icpNumber,
    policeRecordNumber: general.policeRecordNumber,
    policeRecordUrl: general.policeRecordUrl,
    footerNote: general.footerNote,
    announcement: general.announcement,
    maintenanceNotice: general.maintenanceNotice,
    registrationEnabled: auth.registrationEnabled,
    emailVerificationRequired: auth.emailVerificationRequired,
    analytics: {
      enabled: analytics.enabled,
      consentRequired: analytics.consentRequired,
      ga4Id: analytics.ga4Id,
      baiduId: analytics.baiduId,
      customHeadHtml: analytics.customHeadHtml,
      customBodyHtml: analytics.customBodyHtml,
    },
    cookieConsent: {
      enabled: true,
      title: '我们使用 Cookie 保障站点运行并改进体验',
      description:
        '必要 Cookie 用于登录会话与安全校验；分析类 Cookie 仅在您同意后启用，用于统计访问与优化产品。您可随时在「隐私与数据」中撤回同意。',
      acceptAllText: '接受全部',
      rejectNonEssentialText: '仅必要 Cookie',
    },
    termsVersion: version('terms'),
    privacyVersion: version('privacy'),
    statusPageEnabled: sla.statusPageEnabled,
    maintenanceMode: ops.maintenanceMode,
  };
}
