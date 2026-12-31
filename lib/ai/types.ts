import { z } from 'zod';

export const CASE_STEP_ACTIONS = [
  'open_page',
  'click',
  'input',
  'select',
  'submit',
  'wait',
  'assert',
  'api_request',
  'web_visit',
  'manual',
] as const;

export const caseStepSchema = z.object({
  action: z.string().min(1, '动作不能为空').default('manual'),
  target: z.string().default(''),
  input: z.string().default(''),
  expected: z.string().default(''),
});

export const caseStepListSchema = z.array(caseStepSchema).max(30);

export const generatedCaseSchema = z.object({
  title: z.string().min(2, '标题至少 2 个字符').max(120),
  module: z.string().min(1).max(40).default('核心流程'),
  priority: z.enum(['P0', 'P1', 'P2']).default('P1'),
  type: z.enum(['FUNCTIONAL', 'API', 'UI', 'PERFORMANCE', 'SECURITY', 'REGRESSION']).default('FUNCTIONAL'),
  steps: caseStepListSchema,
  expectedResult: z.string().default(''),
  tags: z.array(z.string()).default([]),
});

export type CaseStep = z.infer<typeof caseStepSchema>;
export type GeneratedCase = z.infer<typeof generatedCaseSchema>;

export const GENERATION_SOURCES = ['REQUIREMENT', 'URL', 'OPENAPI', 'EXAMPLE'] as const;
export type GenerationSource = (typeof GENERATION_SOURCES)[number];

export const SOURCE_LABELS: Record<GenerationSource, string> = {
  REQUIREMENT: '需求文本',
  URL: '页面 URL',
  OPENAPI: 'OpenAPI 文档',
  EXAMPLE: '内置示例',
};

export interface GenerationInput {
  sourceType: GenerationSource;
  content: string;
  appName?: string;
  appPlatform?: string;
  baseUrl?: string;
}

export interface GenerationResult {
  cases: GeneratedCase[];
  provider: 'openai' | 'rule';
  providerLabel: string;
  model?: string;
  fallbackReason?: string;
  summary: string;
}

export const generateCasesRequestSchema = z.object({
  applicationId: z.string().min(1).optional(),
  sourceType: z.enum(GENERATION_SOURCES).default('REQUIREMENT'),
  content: z.string().max(60_000).default(''),
  useLlm: z.boolean().optional().default(true),
});
