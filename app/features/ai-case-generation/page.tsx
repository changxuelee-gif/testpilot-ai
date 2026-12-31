import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Bot, CheckCircle2, FileText, Globe, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import { buttonVariants } from '@/components/ui/button';
import {
  ArticleMeta,
  CheckList,
  CtaBanner,
  Eyebrow,
  FactBox,
  MarketingShell,
  Section,
} from '@/components/domain/marketing';

const TITLE = 'AI 用例生成';
const DESCRIPTION = '根据需求文本、页面 URL 与 OpenAPI 文档自动生成结构化测试用例草案，支持人工审核、编辑与一键入库，配置 LLM 失败自动回退规则生成器。';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/features/ai-case-generation' },
};

const INPUTS = [
  { icon: FileText, title: '需求文本 / 仓库说明', desc: '粘贴需求片段、验收标准或仓库 README 摘要，按句子拆分并识别模块、优先级与测试类型。' },
  { icon: Globe, title: '页面 URL', desc: '输入已授权的 Web 地址，结合页面地址语义生成可达性、核心流程、响应式与安全隐私候选用例。' },
  { icon: Bot, title: 'OpenAPI 文档', desc: '导入 OpenAPI URL 或 JSON/YAML 文本，解析路径、方法与摘要，生成接口契约、异常与鉴权校验用例。' },
];

const FAQS = [
  { q: '没有配置 OPENAI_API_KEY 也能生成吗？', a: '可以。平台内置规则生成器，会根据需求要点、URL 与 OpenAPI 路径生成不少于 5 条结构化用例草案，并在界面标明来源为规则生成器。' },
  { q: '配置大模型后生成质量如何保证？', a: '模型输出必须通过 Zod 结构校验；调用失败、超时或结构不合法时自动回退规则生成器，并在结果中明确标识草案来源。所有草案都需人工勾选与编辑后才入库。' },
  { q: '生成的用例包含哪些字段？', a: '包含标题、模块、优先级、测试类型、来源、标签、步骤列表（动作、目标、输入、预期结果）与整体预期结果，可在用例工作台继续编辑。' },
];

export default function AiCaseGenerationPage() {
  return (
    <MarketingShell>
      <div className="border-b border-line bg-sidebar/30">
        <Section className="!py-12 sm:!py-16">
          <Eyebrow>功能 · AI 用例生成</Eyebrow>
          <h1 className="max-w-4xl text-[30px] font-semibold leading-tight tracking-[-0.03em] text-ink sm:text-[38px]">
            把需求、URL 与 OpenAPI 变成可审核的结构化测试用例
          </h1>
          <p className="mt-4 max-w-3xl text-[14px] leading-relaxed text-slate-300">{DESCRIPTION}</p>
          <div className="mt-6 flex flex-wrap gap-2.5">
            <Link href="/register" className={cn(buttonVariants({ size: 'lg' }))}>
              免费试用 <ArrowRight />
            </Link>
            <Link href="/docs" className={cn(buttonVariants({ variant: 'outline', size: 'lg' }))}>
              查看环境变量配置
            </Link>
            <Link href="/blog/api-testing-checklist" className={cn(buttonVariants({ variant: 'ghost', size: 'lg' }))}>
              接口测试清单
            </Link>
          </div>
        </Section>
      </div>

      <Section>
        <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-ink sm:text-[26px]">三种输入，一条审核流水线</h2>
        <div className="mt-5 grid gap-3 md:grid-cols-3">
          {INPUTS.map((item) => (
            <div key={item.title} className="rounded-card border border-line bg-card p-4">
              <item.icon className="h-5 w-5 text-violet-300" />
              <h3 className="mt-3 text-[15px] font-semibold text-ink">{item.title}</h3>
              <p className="mt-2 text-[13px] leading-relaxed text-muted">{item.desc}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section className="border-y border-line bg-sidebar/30 !py-10">
        <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-ink sm:text-[26px]">生成 → 审核 → 编辑 → 入库</h2>
        <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_1fr]">
          <div className="space-y-5">
            <div>
              <h3 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-violet-500/15 text-violet-300">
                  <Sparkles className="h-3.5 w-3.5" />
                </span>
                1. 生成草案并标明来源
              </h3>
              <p className="mt-2 pl-8 text-[13px] leading-relaxed text-muted">
                在工作台粘贴需求或 OpenAPI 后，平台返回结构化草案列表。每条草案包含测试类型、优先级、步骤与预期结果；界面明确展示来源（本地规则生成器或 LLM 适配器），未接入 LLM 不会伪装为模型生成。
              </p>
            </div>
            <div>
              <h3 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-brand/15 text-brand-cyan">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                </span>
                2. 人工勾选与编辑
              </h3>
              <p className="mt-2 pl-8 text-[13px] leading-relaxed text-muted">
                测试人员逐条审核，可修改标题、模块、优先级、类型与步骤，也可取消勾选不需要的草案。只有确认采纳的用例才会入库，避免未经确认的 AI 输出污染测试资产。
              </p>
            </div>
            <div>
              <h3 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-300">
                  <FileText className="h-3.5 w-3.5" />
                </span>
                3. 进入任务与报告
              </h3>
              <p className="mt-2 pl-8 text-[13px] leading-relaxed text-muted">
                入库后的用例可在任务向导中勾选，按 AI 自主、脚本或混合方式执行，并自动进入质量报告与缺陷闭环。
              </p>
            </div>
          </div>
          <div className="space-y-4">
            <CheckList
              items={[
                '默认规则生成器保证不少于 5 条草案，便于直接演示与验收',
                'OpenAI 兼容接口通过环境变量配置，密钥仅在服务端使用，不返回前端',
                '模型响应经 Zod 校验，失败自动回退规则生成器并保留来源标识',
                '步骤字段完整：动作、目标、输入与预期结果',
                '来源标记区分 AI / MANUAL / IMPORTED，便于审计与筛选',
                '支持按模块、标签与优先级筛选并复制、编辑、批量导入',
              ]}
            />
            <FactBox />
          </div>
        </div>
      </Section>

      <Section>
        <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-ink sm:text-[26px]">常见问题</h2>
        <dl className="mt-4 space-y-3">
          {FAQS.map((item) => (
            <div key={item.q} className="rounded-card border border-line bg-card p-4">
              <dt className="text-[14px] font-semibold text-ink">{item.q}</dt>
              <dd className="mt-1.5 text-[13px] leading-relaxed text-muted">{item.a}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-4 flex flex-wrap gap-4 text-[12.5px] text-muted">
          <Link href="/faq" className="hover:text-ink">
            查看全部 FAQ
          </Link>
          <Link href="/features/multi-platform-testing" className="hover:text-ink">
            下一步：多端测试执行
          </Link>
          <Link href="/solutions/ci-cd-testing" className="hover:text-ink">
            接入 CI/CD 质量门禁
          </Link>
          <Link href="/docs" className="hover:text-ink">
            阅读产品文档
          </Link>
        </div>
        <ArticleMeta />
      </Section>
      <CtaBanner title="用一段需求文本，生成你的第一批用例" />
    </MarketingShell>
  );
}
