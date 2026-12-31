import { z } from 'zod';
import { caseStepListSchema } from '@/lib/ai/types';
import { CASE_PRIORITIES, CASE_TYPES } from '@/lib/constants';

export const CASE_SOURCES_ENUM = ['AI', 'MANUAL', 'IMPORTED'] as const;
export const CASE_STATUSES = ['ACTIVE', 'DRAFT', 'ARCHIVED'] as const;

export const caseInputSchema = z.object({
  applicationId: z.string().nullable().optional(),
  title: z.string().trim().min(2, '用例标题至少 2 个字符').max(120, '用例标题最多 120 个字符'),
  module: z.string().trim().min(1, '模块不能为空').max(40).default('核心流程'),
  priority: z.enum(CASE_PRIORITIES).default('P1'),
  type: z.enum(CASE_TYPES).default('FUNCTIONAL'),
  source: z.enum(CASE_SOURCES_ENUM).default('MANUAL'),
  steps: caseStepListSchema.refine((steps) => steps.length >= 1, '至少需要 1 个测试步骤'),
  expectedResult: z.string().trim().max(1200, '预期结果最多 1200 个字符').default(''),
  tags: z.array(z.string().trim().min(1).max(24)).max(12).default([]),
  status: z.enum(CASE_STATUSES).default('ACTIVE'),
});

export type CaseInput = z.input<typeof caseInputSchema>;

export interface ParsedCsvRow {
  [key: string]: string;
}

/** 轻量 CSV 解析：支持双引号转义、引号内逗号与换行 */
export function parseCsv(content: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  const text = content.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i += 1;
      row.push(field);
      field = '';
      if (row.some((cell) => cell.trim() !== '')) rows.push(row);
      row = [];
    } else {
      field += char;
    }
  }
  row.push(field);
  if (row.some((cell) => cell.trim() !== '')) rows.push(row);
  return rows;
}

function normalizeType(raw: string) {
  const value = raw.trim().toUpperCase();
  if ((CASE_TYPES as readonly string[]).includes(value)) return value;
  if (value === 'UI_COMPATIBILITY') return 'UI';
  if (value === 'SECURITY_PRIVACY') return 'SECURITY';
  if (value === 'FUNCTIONAL' || value === '') return 'FUNCTIONAL';
  return value;
}

export interface ImportRowResult {
  index: number;
  title?: string;
  input?: CaseInput;
  error?: string;
}

/** 将 CSV 文本或 JSON 数组/对象解析为用例输入列表，逐行校验并返回错误明细 */
export function parseImportContent(format: 'csv' | 'json', content: string): ImportRowResult[] {
  const results: ImportRowResult[] = [];
  if (format === 'json') {
    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch {
      return [{ index: 0, error: 'JSON 语法错误，请检查内容格式' }];
    }
    const items = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as { cases?: unknown }).cases)
        ? (parsed as { cases: unknown[] }).cases
        : null;
    if (!items) return [{ index: 0, error: 'JSON 需为用例数组，或形如 {"cases":[...]} 的对象' }];

    items.forEach((raw, index) => {
      const item = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
      const rawSteps = Array.isArray(item.steps) ? item.steps : [];
      const steps =
        rawSteps.length > 0
          ? rawSteps.map((step) => {
              const s = (step && typeof step === 'object' ? step : {}) as Record<string, unknown>;
              return {
                action: String(s.action || 'manual'),
                target: String(s.target ?? ''),
                input: typeof s.input === 'string' ? s.input : s.input == null ? '' : JSON.stringify(s.input),
                expected: String(s.expected ?? s.expectedResult ?? ''),
              };
            })
          : [
              {
                action: 'manual',
                target: String(item.module || '核心流程'),
                input: '',
                expected: String(item.expectedResult || '按预期结果完成校验'),
              },
            ];
      const rawTags = Array.isArray(item.tags)
        ? item.tags.map((tag) => String(tag))
        : typeof item.tags === 'string'
          ? item.tags.split(/[|,，]/).map((tag) => tag.trim()).filter(Boolean)
          : [];
      const candidate = {
        title: String(item.title || '').trim(),
        module: String(item.module || '核心流程').trim(),
        priority: String(item.priority || 'P1').trim().toUpperCase(),
        type: normalizeType(String(item.type || 'FUNCTIONAL')),
        source: 'IMPORTED',
        steps,
        expectedResult: String(item.expectedResult || '').trim(),
        tags: rawTags,
        status: 'ACTIVE',
      };
      const parsedRow = caseInputSchema.safeParse(candidate);
      if (parsedRow.success) {
        results.push({ index: index + 1, title: parsedRow.data.title, input: parsedRow.data });
      } else {
        results.push({
          index: index + 1,
          title: candidate.title || undefined,
          error: parsedRow.error.issues.map((issue) => issue.message).join('；'),
        });
      }
    });
    return results;
  }

  const rows = parseCsv(content);
  if (rows.length < 2) return [{ index: 0, error: 'CSV 至少需要表头与 1 行数据' }];
  const headers = rows[0].map((header) => header.trim().toLowerCase());
  if (!headers.includes('title')) return [{ index: 0, error: 'CSV 表头必须包含 title 列' }];

  rows.slice(1).forEach((cells, idx) => {
    const record: ParsedCsvRow = {};
    headers.forEach((header, col) => {
      record[header] = (cells[col] ?? '').trim();
    });
    const rawSteps = record.steps?.trim();
    let steps: Array<{ action: string; target: string; input: string; expected: string }> = [];
    if (rawSteps) {
      try {
        const parsedSteps = JSON.parse(rawSteps) as Array<Record<string, unknown>>;
        if (Array.isArray(parsedSteps)) {
          steps = parsedSteps.map((step) => ({
            action: String(step.action || 'manual'),
            target: String(step.target ?? ''),
            input: typeof step.input === 'string' ? step.input : step.input == null ? '' : JSON.stringify(step.input),
            expected: String(step.expected ?? step.expectedResult ?? ''),
          }));
        }
      } catch {
        steps = [];
      }
    }
    if (!steps.length) {
      steps = [
        {
          action: 'manual',
          target: record.module || '核心流程',
          input: '',
          expected: record.expectedresult || '按预期结果完成校验',
        },
      ];
    }
    const candidate = {
      title: record.title,
      module: record.module || '核心流程',
      priority: (record.priority || 'P1').toUpperCase(),
      type: normalizeType(record.type || 'FUNCTIONAL'),
      source: 'IMPORTED',
      steps,
      expectedResult: record.expectedresult || '',
      tags: record.tags ? record.tags.split(/[|;；,，]/).map((tag) => tag.trim()).filter(Boolean) : [],
      status: 'ACTIVE',
    };
    const parsedRow = caseInputSchema.safeParse(candidate);
    if (parsedRow.success) {
      results.push({ index: idx + 2, title: parsedRow.data.title, input: parsedRow.data });
    } else {
      results.push({
        index: idx + 2,
        title: candidate.title || undefined,
        error: parsedRow.error.issues.map((issue) => issue.message).join('；'),
      });
    }
  });
  return results;
}
