/**
 * 停用仍在使用仓库公开演示密码的账号，并将密码替换为未知随机值。
 * 默认只核查，不写数据库；显式传入 --execute 才会执行。
 *
 * 用法：
 *   npm run security:lock-exposed-demo-accounts
 *   npm run security:lock-exposed-demo-accounts -- --execute
 *
 * 不会重置使用其他密码的正常账号，也不会删除用户、团队或业务数据。
 */
import { randomBytes } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { hashPassword, verifyPassword } from '../lib/auth/password';

const prisma = new PrismaClient();
const EXPOSED_PASSWORD = 'Demo12345!';
const execute = process.argv.includes('--execute');

function maskEmail(email: string) {
  const [local, domain] = email.split('@');
  return `${local.slice(0, 2)}***@${domain || 'unknown'}`;
}

async function main() {
  const users = await prisma.user.findMany({
    where: { isActive: true },
    select: { id: true, email: true, passwordHash: true, isPlatformAdmin: true },
  });

  const exposed: typeof users = [];
  for (const user of users) {
    if (await verifyPassword(EXPOSED_PASSWORD, user.passwordHash)) exposed.push(user);
  }

  if (exposed.length === 0) {
    console.log('未发现仍在使用公开演示密码的活跃账号。');
    return;
  }

  const exposedIds = exposed.map((user) => user.id);
  const exposedAdminCount = exposed.filter((user) => user.isPlatformAdmin).length;
  const remainingAdminCount = await prisma.user.count({
    where: {
      isActive: true,
      isPlatformAdmin: true,
      id: { notIn: exposedIds },
    },
  });

  console.log(`发现 ${exposed.length} 个仍在使用公开演示密码的活跃账号，其中平台管理员 ${exposedAdminCount} 个：`);
  for (const user of exposed) {
    console.log(`- ${maskEmail(user.email)}${user.isPlatformAdmin ? '（平台管理员）' : ''}`);
  }

  if (exposedAdminCount > 0 && remainingAdminCount === 0) {
    throw new Error(
      '执行已中止：停用这些账号后将没有其他活跃平台管理员。请先用 npm run admin:create 创建或重置一个由你控制的正式管理员，再重新运行。',
    );
  }

  if (!execute) {
    console.log('当前为只读核查；确认后追加 --execute 即可停用这些账号并随机化其密码。');
    return;
  }

  const unknownPassword = randomBytes(32).toString('base64url');
  const passwordHash = await hashPassword(unknownPassword);
  const result = await prisma.user.updateMany({
    where: { id: { in: exposedIds } },
    data: { isActive: false, isPlatformAdmin: false, passwordHash },
  });

  console.log(`已停用并随机化 ${result.count} 个账号的密码；其现有登录会话也会因账号停用而失效。`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
