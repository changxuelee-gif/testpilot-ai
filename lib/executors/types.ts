import type { CaseStep, GeneratedCase } from '@/lib/ai/types';
import type { TestType } from '@/lib/constants';

export type ExecutorKind = 'web-playwright' | 'web-http-fallback' | 'api-http' | 'simulated';

export interface LogEntry {
  time: string;
  level: 'info' | 'warn' | 'error' | 'success';
  message: string;
  data?: unknown;
}

export interface ExecutionOutput {
  status: 'PASSED' | 'FAILED' | 'SKIPPED';
  durationMs: number;
  score: number;
  metrics: Record<string, unknown>;
  errorMessage?: string;
  logs: LogEntry[];
  artifacts: Array<{ type: string; name: string; url?: string; description?: string }>;
  executor: ExecutorKind;
  simulated: boolean;
  executorLabel: string;
}

export interface ExecutableApp {
  id: string;
  name: string;
  platform: string;
  baseUrl: string | null;
  config: Record<string, unknown>;
}

export interface ExecutableCase {
  id: string;
  title: string;
  module: string;
  priority: string;
  type: string;
  steps: CaseStep[];
  expectedResult: string;
}

export interface CaseExecutionInput {
  taskId: string;
  projectId: string;
  category: TestType;
  app: ExecutableApp;
  testCase: ExecutableCase;
  environment: string;
  browser: string;
  executionMode: string;
  index: number;
  webSession?: WebSession;
}

export interface WebSession {
  check(url: string, options: WebCheckOptions): Promise<WebCheckResult>;
  close(): Promise<void>;
}

export interface WebCheckOptions {
  mode: 'functional' | 'ui';
  allowLocal: boolean;
  browserName: string;
  artifactDir?: string;
  artifactBase?: string;
}

export interface WebCheckResult {
  executor: 'web-playwright' | 'web-http-fallback';
  label: string;
  status: number | null;
  title: string;
  finalUrl: string;
  consoleErrors: string[];
  pageErrors: string[];
  durationMs: number;
  metrics: Record<string, unknown>;
  artifacts: Array<{ type: string; name: string; url?: string; description?: string }>;
  logs: LogEntry[];
  passed: boolean;
  errorMessage?: string;
  score: number;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function makeLog(level: LogEntry['level'], message: string, data?: unknown): LogEntry {
  return { time: nowIso(), level, message, ...(data !== undefined ? { data } : {}) };
}

export function caseStepsFromCase(testCase: Pick<GeneratedCase, 'steps'>): CaseStep[] {
  return Array.isArray(testCase.steps) ? testCase.steps : [];
}

export function truncateJson(value: unknown, max = 1200): string {
  let text: string;
  try {
    text = typeof value === 'string' ? value : JSON.stringify(value);
  } catch {
    text = String(value);
  }
  return text.length > max ? `${text.slice(0, max)}…(已截断)` : text;
}

export function getAllowLocal(app: ExecutableApp): boolean {
  return app.config?.allowLocal === true;
}
