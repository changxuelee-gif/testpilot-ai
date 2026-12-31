/**
 * 生产环境平台基础数据初始化（不写入任何演示账号与演示业务数据）。
 * 用法：npm run init:platform
 * 重复执行安全：已存在的套餐按 code 保持/更新，法务文档仅在不存在时写入。
 */
import { PrismaClient } from '@prisma/client';
import { DEFAULT_PLANS } from '../lib/billing/defaults';
import { DEFAULT_LEGAL_DOCS } from '../lib/legal-defaults';

const prisma = new PrismaClient();

async function main() {
  let planCount = 0;
  for (const plan of DEFAULT_PLANS) {
    const data = {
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
    };
    const existing = await prisma.plan.findUnique({ where: { code: plan.code } });
    if (existing) {
      await prisma.plan.update({ where: { code: plan.code }, data });
    } else {
      await prisma.plan.create({ data: { code: plan.code, ...data } });
    }
    planCount += 1;
  }

  let legalCreated = 0;
  for (const doc of DEFAULT_LEGAL_DOCS) {
    const existing = await prisma.legalDocument.findUnique({ where: { slug: doc.slug } });
    if (existing) continue;
    await prisma.legalDocument.create({
      data: {
        slug: doc.slug,
        title: doc.title,
        version: doc.version,
        effectiveAt: new Date(),
        contentMd: doc.contentMd,
        published: true,
      },
    });
    legalCreated += 1;
  }

  console.log(`[init:platform] 套餐就绪 ${planCount} 个，新增法务文档 ${legalCreated} 篇，未写入演示数据`);
}

main()
  .catch((error) => {
    console.error('[init:platform] 失败：', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
