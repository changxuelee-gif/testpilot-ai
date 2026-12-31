import { getEnv } from '@/lib/config';
import { generatedCaseSchema, type GenerationInput, type GenerationResult, type GeneratedCase } from '@/lib/ai/types';
import { generateRuleBasedCases, EXAMPLE_REQUIREMENTS } from '@/lib/ai/rule-generator';

function normalizeCase(raw: unknown): GeneratedCase | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  const stepsRaw = Array.isArray(item.steps) ? item.steps : [];
  const steps = stepsRaw.map((step) => {
    const s = (step && typeof step === 'object' ? step : {}) as Record<string, unknown>;
    const input = s.input;
    return {
      action: String(s.action || 'manual').slice(0, 40),
      target: String(s.target ?? '').slice(0, 300),
      input:
        typeof input === 'string'
          ? input.slice(0, 2000)
          : input === undefined || input === null
            ? ''
            : JSON.stringify(input).slice(0, 2000),
      expected: String(s.expected ?? '').slice(0, 500),
    };
  });
  const rawPriority = String(item.priority || 'P1').toUpperCase();
  const rawType = String(item.type || 'FUNCTIONAL').toUpperCase();
  const normalized = {
    title: String(item.title || '').trim().slice(0, 120),
    module: String(item.module || '核心流程').trim().slice(0, 40) || '核心流程',
    priority: ['P0', 'P1', 'P2'].includes(rawPriority) ? rawPriority : 'P1',
    type: ['FUNCTIONAL', 'API', 'UI', 'PERFORMANCE', 'SECURITY', 'REGRESSION'].includes(rawType)
      ? rawType
      : 'FUNCTIONAL',
    steps,
    expectedResult: String(item.expectedResult || item.expected || '').slice(0, 800),
    tags: Array.isArray(item.tags)
      ? item.tags.map((tag) => String(tag).slice(0, 24)).slice(0, 8)
      : ['ai'],
  };
  const parsed = generatedCaseSchema.safeParse(normalized);
  return parsed.success ? parsed.data : null;
}

function buildPrompt(input: GenerationInput): string {
  const sourceLabel =
    input.sourceType === 'OPENAPI'
      ? 'OpenAPI 接口文档'
      : input.sourceType === 'URL'
        ? '页面 URL'
        : input.sourceType === 'EXAMPLE'
          ? '内置示例需求'
          : '需求文本';
  return `你是资深测试架构师。请依据以下${sourceLabel}为「${input.appName || '被测应用'}」(${input.appPlatform || 'WEB'}) 生成 5-8 条结构化测试用例。

要求：
1. 只输出 JSON 对象：{"cases":[...]}，不要 Markdown、不要解释。
2. 每条用例字段：title, module, priority(P0/P1/P2), type(FUNCTIONAL|API|UI|PERFORMANCE|SECURITY|REGRESSION), expectedResult, tags(string[]), steps(array)。
3. 每个 step 字段：action(open_page|click|input|submit|wait|assert|api_request|web_visit|manual), target, input(字符串), expected。
4. 接口测试的 api_request 步骤中，input 为 JSON 字符串：{"method":"GET","path":"/api/xxx","expectedStatus":200,"assertions":[{"path":"data.id","operator":"exists","value":true}]}。
5. 用例覆盖核心流程、边界与异常、权限或安全隐私；禁止编造与需求无关的接口。
6. 全部使用中文，标题简洁可执行。

被测地址：${input.baseUrl || '未提供'}
${sourceLabel}内容：
"""
${input.content.slice(0, 20_000)}
"""`;
}

async function generateWithOpenAi(input: GenerationInput, apiKey: string, baseUrl: string, model: string) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const response = await fetch(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: '你是严谨的软件测试架构师，只返回合法 JSON。' },
          { role: 'user', content: buildPrompt(input) },
        ],
      }),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`LLM 接口返回 HTTP ${response.status}`);
    }
    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = payload.choices?.[0]?.message?.content;
    if (!content) throw new Error('LLM 未返回内容');
    const cleaned = content.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
    const parsed = JSON.parse(cleaned) as { cases?: unknown[] };
    const cases = (Array.isArray(parsed.cases) ? parsed.cases : [])
      .map(normalizeCase)
      .filter((item): item is GeneratedCase => Boolean(item));
    if (cases.length < 5) throw new Error(`LLM 仅返回 ${cases.length} 条有效用例`);
    return cases.slice(0, 10);
  } finally {
    clearTimeout(timer);
  }
}

async function resolveAiConfig() {
  const env = getEnv();
  let enabled = true;
  let apiKey = env.OPENAI_API_KEY;
  // 环境变量显式配置了非默认 Base URL 时视为部署级覆盖，否则以后台「AI 模型」配置为准
  const envCustomBaseUrl =
    env.OPENAI_BASE_URL && env.OPENAI_BASE_URL !== 'https://api.openai.com/v1' ? env.OPENAI_BASE_URL : '';
  let baseUrl = envCustomBaseUrl || env.OPENAI_BASE_URL || 'https://api.openai.com/v1';
  let model = env.OPENAI_MODEL;
  let fallbackToRule = true;
  try {
    const { getCategorySettings } = await import('@/lib/settings');
    const ai = await getCategorySettings('ai');
    enabled = ai.enabled;
    apiKey = ai.apiKey || apiKey;
    baseUrl = envCustomBaseUrl || ai.baseUrl || baseUrl;
    model = ai.model || model;
    fallbackToRule = ai.fallbackToRule;
  } catch {
    // 后台配置读取失败时回退环境变量配置
  }
  return { enabled, apiKey, baseUrl, model, fallbackToRule };
}

export async function generateCases(input: GenerationInput, options?: { useLlm?: boolean }): Promise<GenerationResult> {
  const aiConfig = await resolveAiConfig();
  const useLlm = options?.useLlm !== false;
  let content = input.content || '';
  if (input.sourceType === 'EXAMPLE' && !content.trim()) {
    content = EXAMPLE_REQUIREMENTS[input.appPlatform || 'WEB'] || EXAMPLE_REQUIREMENTS.WEB;
  }
  const normalizedInput: GenerationInput = { ...input, content };

  if (useLlm && aiConfig.enabled && aiConfig.apiKey) {
    try {
      const cases = await generateWithOpenAi(normalizedInput, aiConfig.apiKey, aiConfig.baseUrl, aiConfig.model);
      return {
        cases,
        provider: 'openai',
        providerLabel: `OpenAI 兼容模型 · ${aiConfig.model}`,
        model: aiConfig.model,
        summary: `已调用 ${aiConfig.model} 生成 ${cases.length} 条结构化用例草案，可逐条编辑后入库。`,
      };
    } catch (error) {
      const reason = error instanceof Error ? error.message : '未知错误';
      if (!aiConfig.fallbackToRule) {
        throw new Error(`大模型调用失败且已关闭规则回退：${reason}`);
      }
      const cases = generateRuleBasedCases(normalizedInput);
      return {
        cases,
        provider: 'rule',
        providerLabel: '本地规则引擎（LLM 回退）',
        fallbackReason: reason,
        summary: `大模型调用失败（${reason}），已自动回退本地规则生成 ${cases.length} 条用例。`,
      };
    }
  }

  const cases = generateRuleBasedCases(normalizedInput);
  return {
    cases,
    provider: 'rule',
    providerLabel: '本地规则引擎',
    summary: `已基于${input.sourceType === 'OPENAPI' ? ' OpenAPI 契约' : input.sourceType === 'URL' ? '页面 URL' : input.sourceType === 'EXAMPLE' ? '内置示例' : '需求文本'}生成 ${cases.length} 条结构化用例草案，可逐条编辑后入库。`,
  };
}
