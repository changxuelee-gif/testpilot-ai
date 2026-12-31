import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, ok, badRequest, tooMany } from '@/lib/api/http';
import { requireAuth } from '@/lib/auth/context';
import { writeAudit } from '@/lib/audit';
import { generateCases } from '@/lib/ai/generator';
import { GENERATION_SOURCES, type GenerationSource } from '@/lib/ai/types';
import { EXAMPLE_REQUIREMENTS } from '@/lib/ai/rule-generator';
import { parseConfig } from '@/lib/app-config';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { assertQuota } from '@/lib/billing/quota';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const schema = z.object({
  projectId: z.string().min(1, '请选择所属项目'),
  applicationId: z.string().nullable().optional(),
  sourceType: z.enum(GENERATION_SOURCES).default('REQUIREMENT'),
  content: z.string().max(60_000, '输入内容最多 60000 字').optional().default(''),
  useLlm: z.boolean().optional().default(true),
});

export async function POST(request: Request) {
  return handle(async () => {
    const auth = await requireAuth(request, { permission: 'asset.write' });
    const rate = await checkRateLimit(`ai-generate:${auth.user.id}`, 20, 5 * 60 * 1000);
    if (!rate.allowed) throw tooMany('AI 生成过于频繁，请稍后再试');

    const body = schema.parse(await request.json());
    const project = await prisma.project.findFirst({ where: { id: body.projectId, teamId: auth.teamId } });
    if (!project) throw badRequest('项目不存在或不属于当前团队');

    let app = null;
    if (body.applicationId) {
      app = await prisma.application.findFirst({ where: { id: body.applicationId, projectId: project.id } });
      if (!app) throw badRequest('所选应用不属于该项目');
    }

    let content = body.content.trim();
    const sourceType = body.sourceType as GenerationSource;
    if (sourceType === 'EXAMPLE') {
      const platform = app?.platform || 'WEB';
      const requirement = EXAMPLE_REQUIREMENTS[platform] || EXAMPLE_REQUIREMENTS.WEB;
      content = content || `应用：${app?.name || '示例应用'}\n${requirement}`;
    }

    const config = app ? parseConfig(app.configJson) : {};
    if (sourceType === 'OPENAPI' && !content) {
      if (config.openapi?.sourceUrl) {
        content = config.openapi.sourceUrl;
      } else if (app?.requirementText) {
        throw badRequest('请粘贴 OpenAPI 内容或填写文档地址；当前应用尚未解析 OpenAPI 文档');
      }
    }
    if (sourceType === 'URL' && !content) {
      content = app?.baseUrl || '';
    }
    if ((sourceType === 'REQUIREMENT' || sourceType === 'OPENAPI') && !content) {
      throw badRequest(
        sourceType === 'REQUIREMENT' ? '请输入需求文本或选择内置示例来源' : '请输入 OpenAPI JSON/YAML 内容或文档地址',
      );
    }
    if (sourceType === 'EXAMPLE' && !content) {
      throw badRequest('请选择应用或输入示例需求');
    }

    await assertQuota(auth.teamId, 'aiPerMonth');
    let result;
    try {
      result = await generateCases(
        {
          sourceType,
          content,
          appName: app?.name,
          appPlatform: app?.platform,
          baseUrl: app?.baseUrl || undefined,
        },
        { useLlm: body.useLlm },
      );
    } catch (error) {
      throw badRequest(`用例生成失败：${error instanceof Error ? error.message : '未知错误'}`);
    }

    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: 'ai.cases_generated',
      target: `project:${project.id}`,
      metadata: {
        applicationId: app?.id ?? null,
        sourceType,
        provider: result.provider,
        model: result.model ?? null,
        count: result.cases.length,
        fallback: Boolean(result.fallbackReason),
      },
    });

    return ok({
      provider: result.provider,
      providerLabel: result.providerLabel,
      model: result.model ?? null,
      fallbackReason: result.fallbackReason ?? null,
      summary: result.summary,
      sourceType,
      applicationId: app?.id ?? null,
      cases: result.cases,
    });
  });
}
