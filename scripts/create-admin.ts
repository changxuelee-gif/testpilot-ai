/**
 * 创建或提升平台管理员账号。
 * 用法：
 *   npm run admin:create -- --email admin@example.com --password "StrongPass123!" --name "管理员"
 * 也可通过环境变量 ADMIN_EMAIL / ADMIN_PASSWORD / ADMIN_NAME 传入。
 */
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../lib/auth/password';

const prisma = new PrismaClient();

function readArg(name: string): string | undefined {
  const idx = process.argv.indexOf(`--${name}`);
  if (idx >= 0 && process.argv[idx + 1]) return process.argv[idx + 1];
  const prefix = `--${name}=`;
  const inline = process.argv.find((arg) => arg.startsWith(prefix));
  return inline ? inline.slice(prefix.length) : undefined;
}

function slugify(input: string) {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  return base || 'team';
}

async function main() {
  const email = (readArg('email') || process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = readArg('password') || process.env.ADMIN_PASSWORD || '';
  const name = (readArg('name') || process.env.ADMIN_NAME || '平台管理员').trim();

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error('请提供有效的管理员邮箱：npm run admin:create -- --email admin@example.com --password "StrongPass123!"');
    process.exit(1);
  }
  if (password && password.length < 8) {
    console.error('密码至少 8 位');
    process.exit(1);
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    const updated = await prisma.user.update({
      where: { id: existing.id },
      data: {
        isPlatformAdmin: true,
        isActive: true,
        emailVerifiedAt: existing.emailVerifiedAt || new Date(),
        ...(password ? { passwordHash: await hashPassword(password) } : {}),
        ...(readArg('name') ? { name } : {}),
      },
    });
    console.log(`已提升为平台管理员：${updated.email}（${updated.id}）`);
    return;
  }

  if (!password || password.length < 8) {
    console.error('创建新管理员账号必须提供至少 8 位密码');
    process.exit(1);
  }

  const passwordHash = await hashPassword(password);
  const account = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email,
        name,
        passwordHash,
        isPlatformAdmin: true,
        isActive: true,
        emailVerifiedAt: new Date(),
      },
    });
    const teamName = `${name} 的团队`;
    let slug = slugify(email.split('@')[0]);
    let suffix = 0;
    while (await tx.team.findUnique({ where: { slug } })) {
      suffix += 1;
      slug = `${slugify(email.split('@')[0])}-${suffix}`;
    }
    const team = await tx.team.create({
      data: { name: teamName, slug, ownerId: user.id, plan: 'FREE' },
    });
    await tx.membership.create({
      data: { teamId: team.id, userId: user.id, role: 'OWNER' },
    });
    const plan = await tx.plan.findUnique({ where: { code: 'FREE' } });
    if (plan) {
      await tx.subscription.create({
        data: {
          teamId: team.id,
          planCode: plan.code,
          status: 'ACTIVE',
          billingCycle: 'MONTHLY',
          createdBy: 'admin:create',
        },
      });
      await tx.team.update({ where: { id: team.id }, data: { plan: plan.code } });
    }
    return user;
  });
  console.log(`已创建平台管理员：${account.email}（${account.id}）`);
}

main()
  .catch((error) => {
    console.error('创建管理员失败：', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
