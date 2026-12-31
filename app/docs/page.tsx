import type { Metadata } from 'next';
import Link from 'next/link';
import { BookOpen, TerminalSquare } from 'lucide-react';
import { cn } from '@/lib/utils';
import { buttonVariants } from '@/components/ui/button';
import {
  ArticleMeta,
  CtaBanner,
  Eyebrow,
  FactBox,
  JsonLd,
  MarketingShell,
  Section,
} from '@/components/domain/marketing';

const TITLE = '产品文档与快速开始';
const DESCRIPTION = 'TestPilot AI 快速开始、环境变量、演示账号、核心 API、CI Token 接入、支持矩阵、执行器限制与 Changelog。';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/docs' },
};

const QUICK_START = `npm install
cp .env.example .env   # 填写 DATABASE_URL（MySQL 8）、REDIS_URL、AUTH_SECRET、APP_URL
npx prisma migrate deploy
npx prisma db seed     # 仅演示环境；生产请改用 npm run admin:create
npm run dev
npm run worker         # 另开终端消费 BullMQ 任务队列
# 生产域名：https://test.tengxiangtech.com`;

const ENV_VARS = [
  { key: 'DATABASE_URL', desc: 'MySQL 8.0+（utf8mb4）连接串，例如 mysql://user:pass@host:3306/testpilot?connection_limit=10。' },
  { key: 'REDIS_URL', desc: 'Redis 7 连接串，用于 BullMQ 任务队列与分布式限流；未配置时回退进程内队列与内存限流。' },
  { key: 'AUTH_SECRET', desc: '会话签名与后台密钥加密派生密钥（至少 32 字符），生产环境必须替换为高强度随机字符串。' },
  { key: 'APP_URL', desc: '站点对外地址，生产固定为 https://test.tengxiangtech.com，用于回调、SEO 与邮件链接。' },
  { key: 'PLATFORM_ADMIN_EMAILS', desc: '平台管理员邮箱列表（逗号分隔）；也可用 npm run admin:create 创建或提升管理员。' },
  { key: 'OPENAI_API_KEY', desc: '可选。也可在管理后台「AI 模型」配置或关闭；调用失败时自动回退本地规则生成器。' },
  { key: 'OPENAI_BASE_URL', desc: '可选。OpenAI 兼容接口地址，默认 https://api.openai.com/v1。' },
  { key: 'OPENAI_MODEL', desc: '可选。模型名称，默认 gpt-4o-mini。' },
];

const API_GROUPS = [
  { group: '认证与团队', items: ['POST /api/auth/register', 'POST /api/auth/login', 'POST /api/auth/logout', 'PATCH /api/auth/profile', 'GET / PATCH /api/teams/[id]', 'GET / POST /api/teams/[id]/members', 'PATCH / DELETE /api/teams/[id]/members/[membershipId]'] },
  { group: '项目与资产', items: ['GET / POST /api/projects', 'PATCH / DELETE /api/projects/[id]', 'GET / POST /api/projects/[id]/token', 'GET / POST /api/apps', 'GET / PATCH / DELETE /api/apps/[id]', 'POST /api/apps/examples', 'POST /api/uploads'] },
  { group: '用例与 AI', items: ['GET / POST /api/cases', 'GET / PATCH / DELETE /api/cases/[id]', 'POST /api/cases/[id]/duplicate', 'POST /api/cases/bulk', 'POST /api/cases/import', 'POST /api/ai/generate-cases'] },
  { group: '任务与执行', items: ['GET / POST /api/tasks', 'GET /api/tasks/[id]', 'POST /api/tasks/[id]/start', 'POST /api/tasks/[id]/cancel', 'POST /api/tasks/[id]/duplicate', 'POST /api/tasks/[id]/rerun-failed'] },
  { group: '报告与分享', items: ['GET /api/reports', 'GET /api/reports/[id]', 'GET /api/reports/[id]/export?format=html|json', 'GET /api/share/reports/[token]', 'GET /api/share/reports/[token]/export?format=html|json'] },
  { group: '缺陷与集成', items: ['GET / POST /api/defects', 'GET / PATCH /api/defects/[id]', 'POST /api/defects/[id]/comments', 'POST /api/defects/[id]/sync', 'GET / POST /api/integrations', 'PATCH / DELETE /api/integrations/[id]', 'POST /api/integrations/[id]/test'] },
  { group: 'CI 与审计', items: ['POST /api/ci/tasks（Bearer 项目 Token）', 'GET /api/ci/tasks/[id]（Bearer 项目 Token）', 'GET /api/audit-logs', 'GET /api/devices'] },
];

const CHANGELOG = [
  {
    version: 'v1.0.0',
    date: '2026-12-31',
    changes: [
      '商业交付版发布：数据库切换为 MySQL 8，支持 Redis + BullMQ 独立 Worker，提供健康检查与 Docker / Nginx 部署方案。',
      '新增计费套餐、订阅、配额限制、订单与发票流程；支持对公转账 + 管理员确认收款与发票开具。',
      '新增邮件服务（SMTP / Resend / 日志模式）、邮箱验证、找回密码与业务通知模板，发送记录可审计。',
      '新增隐私合规能力：法务文档管理、Cookie 同意、个人数据导出与删除/注销请求处理。',
      '新增客服工单与 SLA 时限、公开状态页 /status、/sla 与管理员审计日志。',
      '新增完整管理后台：站点与备案、计费支付、邮件、统计代码、SLA、注册登录、AI 模型、运维安全、套餐、客户、订单、工单、内容与监控。',
    ],
  },
  { version: 'v0.1.0', date: '2026-12-30', changes: ['基础版发布：认证与多租户 RBAC、五端应用资产、AI 用例生成与审核入库、任务向导与 Web/API 执行器、五类测试报告与导出分享、缺陷闭环、集成中心与 CI Token、设备资源页与审计日志。'] },
];

export default function DocsPage() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'TechArticle',
    headline: 'TestPilot AI 产品文档与快速开始',
    description: DESCRIPTION,
    datePublished: '2026-12-10',
    dateModified: '2026-12-30',
    inLanguage: 'zh-CN',
    author: { '@type': 'Organization', name: 'TestPilot AI 产品与工程团队' },
  };

  return (
    <MarketingShell>
      <JsonLd data={jsonLd} />
      <div className="border-b border-line bg-sidebar/30">
        <Section className="!py-12 sm:!py-16">
          <Eyebrow>文档</Eyebrow>
          <h1 className="max-w-4xl text-[30px] font-semibold leading-tight tracking-[-0.03em] text-ink sm:text-[38px]">
            快速开始、API 参考与执行器边界
          </h1>
          <p className="mt-4 max-w-3xl text-[14px] leading-relaxed text-slate-300">{DESCRIPTION}</p>
          <div className="mt-6 flex flex-wrap gap-2.5">
            <Link href="/register" className={cn(buttonVariants({ size: 'lg' }))}>
              免费注册 <BookOpen className="h-4 w-4" />
            </Link>
            <Link href="/features/ai-case-generation" className={cn(buttonVariants({ variant: 'outline', size: 'lg' }))}>
              AI 用例生成
            </Link>
            <Link href="/solutions/ci-cd-testing" className={cn(buttonVariants({ variant: 'ghost', size: 'lg' }))}>
              CI/CD 接入示例
            </Link>
          </div>
        </Section>
      </div>

      <Section className="space-y-10">
        <div id="quick-start">
          <h2 className="flex items-center gap-2 text-[22px] font-semibold tracking-[-0.02em] text-ink">
            <TerminalSquare className="h-5 w-5 text-brand-cyan" /> 快速开始
          </h2>
          <p className="mt-2 text-[13px] leading-relaxed text-muted">
            先准备好 MySQL 8 数据库与 Redis 7 实例并填写 .env，再执行迁移与种子；演示数据仅用于演示环境，生产环境请改用 npm run admin:create 创建管理员。
          </p>
          <pre className="mt-3 overflow-auto rounded-card border border-line bg-canvas p-4 font-mono text-[12px] leading-relaxed text-slate-300">{QUICK_START}</pre>
          <p className="mt-2 text-[13px] leading-relaxed text-muted">
            生产环境使用 MySQL 8 + Redis 7，任务由独立 Worker（npm run worker）消费 BullMQ 队列；未配置 Redis 时自动回退进程内队列与内存限流。初始化后即可使用演示账号登录。
          </p>
          <p className="mt-2 text-[12.5px] text-muted">
            生产构建：<code className="rounded bg-hover px-1 py-0.5 font-mono text-[11.5px]">npm run build && npm start</code>；测试：
            <code className="rounded bg-hover px-1 py-0.5 font-mono text-[11.5px]">npm test</code> 与{' '}
            <code className="rounded bg-hover px-1 py-0.5 font-mono text-[11.5px]">npm run test:e2e</code>。
          </p>
        </div>

        <div id="env">
          <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-ink">环境变量</h2>
          <div className="mt-3 table-wrap rounded-card border border-line bg-card">
            <table className="data-table">
              <thead>
                <tr>
                  <th>变量</th>
                  <th>说明</th>
                </tr>
              </thead>
              <tbody>
                {ENV_VARS.map((item) => (
                  <tr key={item.key}>
                    <td className="whitespace-nowrap font-mono text-[12px] text-cyan-200">{item.key}</td>
                    <td className="text-[12.5px] leading-relaxed text-slate-300">{item.desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[12px] text-muted">所有密钥仅保存在服务端环境变量与加密存储中，不会通过 API 返回给前端。</p>
        </div>

        <div id="api">
          <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-ink">核心 API</h2>
          <p className="mt-2 text-[13px] leading-relaxed text-muted">
            所有 REST 路由位于 <code className="rounded bg-hover px-1 py-0.5 font-mono text-[11.5px]">/api/*</code>。列表返回{' '}
            <code className="rounded bg-hover px-1 py-0.5 font-mono text-[11.5px]">{'{ data, total, page, pageSize }'}</code>，错误返回{' '}
            <code className="rounded bg-hover px-1 py-0.5 font-mono text-[11.5px]">{'{ error: { code, message, details? } }'}</code>
            。除登录、注册与公开分享接口外，均需 HttpOnly 会话 Cookie；服务端按团队成员身份与角色校验，不信任前端传入的 teamId。
          </p>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {API_GROUPS.map((group) => (
              <div key={group.group} className="rounded-card border border-line bg-card p-4">
                <h3 className="text-[13.5px] font-semibold text-ink">{group.group}</h3>
                <ul className="mt-2 space-y-1.5">
                  {group.items.map((item) => (
                    <li key={item} className="font-mono text-[11.5px] leading-relaxed text-slate-300">
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div id="ci">
          <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-ink">CI Token 与质量门禁</h2>
          <p className="mt-2 text-[13px] leading-relaxed text-muted">
            在控制台「集成中心」选择项目即可查看或轮换项目 Token（以 tp_live_ 开头）。CI 请求使用{' '}
            <code className="rounded bg-hover px-1 py-0.5 font-mono text-[11.5px]">Authorization: Bearer &lt;项目 Token&gt;</code>。触发与查询接口见{' '}
            <Link href="/solutions/ci-cd-testing" className="text-blue-300 hover:text-cyan-300">
              CI/CD 方案页
            </Link>{' '}
            与{' '}
            <Link href="/blog/ci-cd-integration-guide" className="text-blue-300 hover:text-cyan-300">
              CI 接入指南
            </Link>
            。退出码：0 通过、1 门禁阻断、2 任务失败/取消、3 轮询超时。
          </p>
        </div>

        <div id="support-matrix">
          <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-ink">支持矩阵与执行器限制</h2>
          <div className="mt-3 table-wrap rounded-card border border-line bg-card">
            <table className="data-table">
              <thead>
                <tr>
                  <th>平台</th>
                  <th>资产接入</th>
                  <th>执行器</th>
                  <th>说明</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="text-[12.5px] text-ink">Web</td>
                  <td className="text-[12.5px] text-slate-300">URL / 需求文本 / 仓库</td>
                  <td className="text-[12.5px] text-cyan-300">真实：Playwright（失败回退 HTTP）</td>
                  <td className="text-[12.5px] text-muted">可达性、标题、控制台错误、基础性能；仅限已授权目标</td>
                </tr>
                <tr>
                  <td className="text-[12.5px] text-ink">API</td>
                  <td className="text-[12.5px] text-slate-300">OpenAPI URL / 文本 / 请求配置</td>
                  <td className="text-[12.5px] text-cyan-300">真实：HTTP 请求检查</td>
                  <td className="text-[12.5px] text-muted">状态码、响应时间与 JSON 断言；阻止内网与元数据地址</td>
                </tr>
                <tr>
                  <td className="text-[12.5px] text-ink">APP</td>
                  <td className="text-[12.5px] text-slate-300">安装包元信息（≤200MB 文件信息）/ 仓库</td>
                  <td className="text-[12.5px] text-amber-300">模拟执行</td>
                  <td className="text-[12.5px] text-muted">不执行真实安装与真机运行；报告明确标注模拟来源</td>
                </tr>
                <tr>
                  <td className="text-[12.5px] text-ink">小程序 / 快应用</td>
                  <td className="text-[12.5px] text-slate-300">名称 / 需求文本 / 仓库</td>
                  <td className="text-[12.5px] text-amber-300">模拟执行</td>
                  <td className="text-[12.5px] text-muted">保留统一资产、用例、任务与报告模型，适配器后续接入</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[12px] leading-relaxed text-muted">
            安全限制：默认仅允许 HTTP/HTTPS 测试目标，阻止云元数据地址与内网扫描，除非用户明确添加本地示例并授权；执行器不会对未配置目标发起请求。
          </p>
        </div>

        <div id="architecture">
          <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-ink">架构与生产替换说明</h2>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <FactBox title="当前架构事实" />
            <div className="rounded-card border border-line bg-card p-4 text-[12.5px] leading-relaxed text-muted">
              <div className="text-[12.5px] font-semibold text-ink">生产部署与扩展路径</div>
              <ul className="mt-2 space-y-1.5">
                <li>• 数据库：MySQL 8.0+（utf8mb4），执行 prisma migrate deploy 完成结构初始化与升级。</li>
                <li>• 队列：配置 REDIS_URL 后自动切换 BullMQ，配合 npm run worker 独立消费；未配置时回退进程内队列。</li>
                <li>• 部署：提供 Dockerfile / docker-compose.yml 与 Nginx 配置（test.tengxiangtech.com），并附 MySQL 备份脚本。</li>
                <li>• 执行器：Web 与 API 为真实检查器；APP/小程序/快应用为模拟适配器，可在 lib/executors 中扩展真实适配器。</li>
                <li>• AI 与邮件：均在管理后台配置，密钥加密保存；AI 不可用时回退规则生成，邮件未配置时回退日志记录。</li>
                <li>• 在线支付：订单 + 对公转账 + 管理员确认收款已可用，支付宝/微信/Stripe 在线支付通道为预留能力。</li>
              </ul>
            </div>
          </div>
        </div>

        <div id="changelog">
          <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-ink">Changelog</h2>
          <div className="mt-3 space-y-3">
            {CHANGELOG.map((entry) => (
              <div key={entry.version} className="rounded-card border border-line bg-card p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-brand/30 bg-brand/10 px-2 py-0.5 font-mono text-[11px] text-blue-200">{entry.version}</span>
                  <span className="text-[11.5px] text-muted">{entry.date}</span>
                </div>
                <ul className="mt-2 space-y-1.5">
                  {entry.changes.map((change) => (
                    <li key={change} className="text-[12.5px] leading-relaxed text-slate-300">
                      {change}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <div className="mt-4">
            <ArticleMeta />
          </div>
        </div>
        <div className="flex flex-wrap gap-4 text-[12.5px] text-muted">
          <Link href="/register" className="hover:text-ink">
            立即注册
          </Link>
          <Link href="/features/ai-case-generation" className="hover:text-ink">
            AI 用例生成
          </Link>
          <Link href="/features/multi-platform-testing" className="hover:text-ink">
            多端测试执行
          </Link>
          <Link href="/faq" className="hover:text-ink">
            常见问题
          </Link>
          <Link href="/blog" className="hover:text-ink">
            实践博客
          </Link>
        </div>
      </Section>
      <CtaBanner title="按文档完成初始化，用演示账号体验完整闭环" />
    </MarketingShell>
  );
}
