import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, GitBranch, KeyRound, RefreshCw, ShieldCheck, TerminalSquare } from 'lucide-react';
import { cn } from '@/lib/utils';
import { buttonVariants } from '@/components/ui/button';
import {
  ArticleMeta,
  CtaBanner,
  Eyebrow,
  FactBox,
  MarketingShell,
  Section,
} from '@/components/domain/marketing';

const TITLE = 'CI/CD 测试与质量门禁';
const DESCRIPTION = '使用项目 Token 与 REST API 在流水线中触发多端测试任务、轮询结果，并根据退出码执行质量门禁，支持 Webhook 通知与缺陷同步。';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/solutions/ci-cd-testing' },
};

const TRIGGER_CURL = `curl -X POST "http://localhost:3000/api/ci/tasks" \\
  -H "Authorization: Bearer $TESTPILOT_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "applicationId": "<APPLICATION_ID>",
    "name": "CI 回归 · main",
    "types": ["FUNCTIONAL", "API", "SECURITY_PRIVACY"],
    "caseIds": ["<CASE_ID_1>", "<CASE_ID_2>"],
    "executionMode": "HYBRID",
    "environment": "Staging / 预发环境"
  }'`;

const POLL_CURL = `curl -s "http://localhost:3000/api/ci/tasks/<TASK_ID>" \\
  -H "Authorization: Bearer $TESTPILOT_TOKEN" \\
  | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const r=JSON.parse(s).data;console.log(r.status, r.summary.score, r.exitCode);process.exit(r.status==='COMPLETED'||r.status==='FAILED'||r.status==='CANCELLED'?r.exitCode:0)})"`;

const NODE_SCRIPT = `// testpilot-gate.mjs — Node 18+ 可直接运行
const base = process.env.TESTPILOT_URL || 'http://localhost:3000';
const token = process.env.TESTPILOT_TOKEN;
const headers = { Authorization: \`Bearer \${token}\`, 'Content-Type': 'application/json' };

const payload = {
  applicationId: process.env.TESTPILOT_APP_ID,
  name: 'GitHub Actions · quality gate',
  types: ['FUNCTIONAL', 'API', 'SECURITY_PRIVACY'],
  caseIds: (process.env.TESTPILOT_CASE_IDS || '').split(',').filter(Boolean),
  executionMode: 'HYBRID',
  environment: 'Staging / 预发环境',
};

const created = await fetch(\`\${base}/api/ci/tasks\`, {
  method: 'POST',
  headers,
  body: JSON.stringify(payload),
}).then((r) => r.json());

if (!created.data?.taskId) {
  console.error('创建任务失败', created.error);
  process.exit(2);
}
const taskId = created.data.taskId;

for (let i = 0; i < 80; i += 1) {
  await new Promise((resolve) => setTimeout(resolve, 1500));
  const poll = await fetch(\`\${base}/api/ci/tasks/\${taskId}\`, { headers }).then((r) => r.json());
  const result = poll.data;
  console.log(\`[\${result.status}] \${result.progress}%\`);
  if (['COMPLETED', 'FAILED', 'CANCELLED'].includes(result.status)) {
    if (result.report?.shareUrl) console.log('报告分享链接:', result.report.shareUrl);
    process.exit(result.exitCode);
  }
}
console.error('等待测试任务超时');
process.exit(3);`;

export default function CiCdTestingPage() {
  return (
    <MarketingShell>
      <div className="border-b border-line bg-sidebar/30">
        <Section className="!py-12 sm:!py-16">
          <Eyebrow>方案 · CI/CD 测试</Eyebrow>
          <h1 className="max-w-4xl text-[30px] font-semibold leading-tight tracking-[-0.03em] text-ink sm:text-[38px]">
            把 AI 测试与质量门禁接入你的交付流水线
          </h1>
          <p className="mt-4 max-w-3xl text-[14px] leading-relaxed text-slate-300">{DESCRIPTION}</p>
          <div className="mt-6 flex flex-wrap gap-2.5">
            <Link href="/register" className={cn(buttonVariants({ size: 'lg' }))}>
              获取项目 Token <ArrowRight />
            </Link>
            <Link href="/docs" className={cn(buttonVariants({ variant: 'outline', size: 'lg' }))}>
              查看 API 文档
            </Link>
            <Link href="/blog/ci-cd-integration-guide" className={cn(buttonVariants({ variant: 'ghost', size: 'lg' }))}>
              阅读 CI/CD 接入指南
            </Link>
          </div>
        </Section>
      </div>

      <Section>
        <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-ink sm:text-[26px]">三步完成流水线接入</h2>
        <div className="mt-5 grid gap-3 md:grid-cols-3">
          {[
            { icon: KeyRound, title: '1. 获取项目 Token', desc: '在控制台「集成中心」选择项目，OWNER 或 ADMIN 可查看并轮换 Token（tp_live_ 前缀）。将其保存为流水线的加密变量 TESTPILOT_TOKEN。' },
            { icon: TerminalSquare, title: '2. 触发并轮询任务', desc: '使用 POST /api/ci/tasks 创建任务，响应包含 taskId 与 pollUrl；再通过 GET /api/ci/tasks/{taskId} 查询状态、进度、摘要与报告地址。' },
            { icon: ShieldCheck, title: '3. 按退出码门禁', desc: 'exitCode 为 0 表示通过，1 表示质量门禁阻断（低于阈值或关键失败），2 表示任务失败/取消，3 表示等待超时。流水线据此阻断或放行。' },
          ].map((item) => (
            <div key={item.title} className="rounded-card border border-line bg-card p-4">
              <item.icon className="h-5 w-5 text-brand-cyan" />
              <h3 className="mt-3 text-[15px] font-semibold text-ink">{item.title}</h3>
              <p className="mt-2 text-[13px] leading-relaxed text-muted">{item.desc}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section className="border-y border-line bg-sidebar/30 !py-10">
        <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-ink sm:text-[26px]">可直接复制的接入示例</h2>
        <p className="mt-2 text-[13px] leading-relaxed text-muted">
          控制台「集成中心」会根据当前部署地址与所选应用自动生成以下命令，无需手动拼接。所有 CI 接口响应外层均为 <code className="rounded bg-hover px-1 py-0.5 font-mono text-[12px] text-slate-200">{'{ data }'}</code> 结构。
        </p>
        <div className="mt-5 space-y-4">
          <div>
            <h3 className="flex items-center gap-2 text-[14px] font-semibold text-ink">
              <GitBranch className="h-4 w-4 text-brand-cyan" /> 触发任务（curl）
            </h3>
            <pre className="mt-2 overflow-auto rounded-card border border-line bg-canvas p-3.5 font-mono text-[12px] leading-relaxed text-slate-300">{TRIGGER_CURL}</pre>
          </div>
          <div>
            <h3 className="flex items-center gap-2 text-[14px] font-semibold text-ink">
              <RefreshCw className="h-4 w-4 text-brand-cyan" /> 轮询结果（curl）
            </h3>
            <pre className="mt-2 overflow-auto rounded-card border border-line bg-canvas p-3.5 font-mono text-[12px] leading-relaxed text-slate-300">{POLL_CURL}</pre>
          </div>
          <div>
            <h3 className="flex items-center gap-2 text-[14px] font-semibold text-ink">
              <TerminalSquare className="h-4 w-4 text-brand-cyan" /> 门禁脚本（Node.js 18+）
            </h3>
            <pre className="mt-2 max-h-[420px] overflow-auto rounded-card border border-line bg-canvas p-3.5 font-mono text-[12px] leading-relaxed text-slate-300">{NODE_SCRIPT}</pre>
          </div>
        </div>
        <div className="mt-4">
          <FactBox title="CI 与执行器边界" />
        </div>
      </Section>

      <Section>
        <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-ink sm:text-[26px]">通知与缺陷同步，让门禁结果触达负责人</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {[
            '通知通道：飞书机器人、钉钉机器人、企业微信机器人、Slack Webhook 与通用 Webhook。',
            '通知事件：任务完成、任务失败、缺陷创建、缺陷指派、报告生成。',
            '缺陷工具：Jira 与 Linear 字段配置，通用 Webhook 可同步缺陷并回写外部单号与链接。',
            '凭据安全：密钥在服务端脱敏保存，接口仅返回掩码与是否已配置。',
          ].map((item) => (
            <div key={item} className="rounded-card border border-line bg-card px-4 py-3 text-[13px] leading-relaxed text-slate-300">
              {item}
            </div>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap gap-4 text-[12.5px] text-muted">
          <Link href="/features/multi-platform-testing" className="hover:text-ink">
            多端测试执行能力
          </Link>
          <Link href="/features/ai-case-generation" className="hover:text-ink">
            AI 用例生成
          </Link>
          <Link href="/docs" className="hover:text-ink">
            文档：CI Token 与 API
          </Link>
          <Link href="/pricing" className="hover:text-ink">
            套餐与定价
          </Link>
          <Link href="/blog/api-testing-checklist" className="hover:text-ink">
            接口测试清单
          </Link>
        </div>
        <ArticleMeta />
      </Section>
      <CtaBanner title="在流水线里运行第一道 AI 质量门禁" />
    </MarketingShell>
  );
}
