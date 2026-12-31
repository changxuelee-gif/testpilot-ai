import { z } from 'zod';

const DEV_SECRET = 'testpilot-local-dev-secret-change-in-production-2026';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1).default('mysql://root@127.0.0.1:3306/testpilot'),
  REDIS_URL: z.string().optional().default(''),
  AUTH_SECRET: z
    .string()
    .min(32, 'AUTH_SECRET 至少需要 32 个字符')
    .default(DEV_SECRET),
  APP_URL: z.string().url().default('http://localhost:3000'),
  PLATFORM_ADMIN_EMAILS: z.string().optional().default(''),
  OPENAI_API_KEY: z.string().optional().default(''),
  OPENAI_BASE_URL: z.string().url().default('https://api.openai.com/v1'),
  OPENAI_MODEL: z.string().default('gpt-4o-mini'),
  CHROME_PATH: z.string().optional(),
});

export type AppEnv = z.infer<typeof schema>;

let cached: AppEnv | null = null;

export function getEnv(): AppEnv {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const message = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ');
    throw new Error(`环境变量校验失败: ${message}`);
  }
  if (parsed.data.NODE_ENV === 'production') {
    if (parsed.data.AUTH_SECRET === DEV_SECRET) {
      throw new Error('生产环境禁止使用默认 AUTH_SECRET，请配置随机密钥（至少 32 字符）');
    }
    if (!parsed.data.DATABASE_URL.startsWith('mysql://')) {
      throw new Error('生产环境 DATABASE_URL 必须使用 mysql:// 连接串');
    }
  }
  cached = parsed.data;
  return cached;
}

export function resetEnvCache() {
  cached = null;
}

export function getPlatformAdminEmails(): string[] {
  return getEnv()
    .PLATFORM_ADMIN_EMAILS.split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

export const SESSION_COOKIE = 'tp_session';
export const CONSENT_COOKIE = 'tp_consent';
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;
export const SITE_DOMAIN = 'test.tengxiangtech.com';
