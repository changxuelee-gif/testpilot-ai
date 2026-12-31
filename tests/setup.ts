import fs from 'node:fs';
import path from 'node:path';

// 加载本地 .env，保证 Vitest 中的 Prisma / 加密 / 会话读取与开发环境一致的配置
const envPath = path.resolve(process.cwd(), '.env');
if (fs.existsSync(envPath)) {
  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const idx = line.indexOf('=');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    let value = line.slice(idx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env) || process.env[key] === '') {
      process.env[key] = value;
    }
  }
}

if (!process.env.DATABASE_URL) process.env.DATABASE_URL = 'mysql://root@127.0.0.1:3306/testpilot';
if (!process.env.APP_URL) process.env.APP_URL = 'http://localhost:3000';
