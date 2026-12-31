import fs from 'fs';
import path from 'path';
import { assertSafeResolvedTarget, validateTargetUrl } from '@/lib/security/url-guard';
import {
  makeLog,
  truncateJson,
  type LogEntry,
  type WebCheckOptions,
  type WebCheckResult,
  type WebSession,
} from '@/lib/executors/types';

type PlaywrightModule = typeof import('playwright-core');
type Browser = Awaited<ReturnType<PlaywrightModule['chromium']['launch']>>;
type Page = Awaited<ReturnType<Browser['newPage']>>;
type BrowserContext = Awaited<ReturnType<Browser['newContext']>>;

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter((value): value is string => Boolean(value));

function findChromePath(): string | null {
  for (const candidate of CHROME_CANDIDATES) {
    try {
      if (fs.existsSync(candidate)) return candidate;
    } catch {
      // continue
    }
  }
  return null;
}

async function httpFallback(url: string, options: WebCheckOptions, started: number): Promise<WebCheckResult> {
  const logs: LogEntry[] = [makeLog('warn', 'Playwright 浏览器内核不可用，已降级为 HTTP 可达性检查（真实请求，但不采集浏览器渲染指标）')];
  try {
    await assertSafeResolvedTarget(url, { allowLocal: options.allowLocal });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);
    const response = await fetch(url, {
      method: 'GET',
      redirect: 'manual',
      signal: controller.signal,
      headers: { 'User-Agent': 'TestPilot-AI/0.1 WebChecker', Accept: 'text/html,application/xhtml+xml,*/*' },
    });
    clearTimeout(timer);
    const html = await response.text();
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim().slice(0, 200) : '';
    const durationMs = Date.now() - started;
    const okStatus = response.status >= 200 && response.status < 400;
    const passed = options.mode === 'functional' ? okStatus && title.length > 0 : okStatus;
    logs.push(makeLog('info', `HTTP 降级检查：status=${response.status}，title="${title}"，耗时 ${durationMs}ms`));
    return {
      executor: 'web-http-fallback',
      label: 'Web HTTP 降级检查',
      status: response.status,
      title,
      finalUrl: url,
      consoleErrors: [],
      pageErrors: [],
      durationMs,
      metrics: {
        httpStatus: response.status,
        title,
        htmlBytes: Buffer.byteLength(html, 'utf8'),
        durationMs,
        renderCheckPerformed: false,
        fallbackReason: 'Playwright/Chrome 不可用',
      },
      artifacts: [],
      logs,
      passed,
      errorMessage: passed ? undefined : !okStatus ? `目标返回 HTTP ${response.status}` : '页面标题为空，无法通过基础可达性检查',
      score: passed ? 100 : 40,
    };
  } catch (error) {
    const durationMs = Date.now() - started;
    const message = error instanceof Error ? error.message : 'HTTP 检查失败';
    logs.push(makeLog('error', message));
    return {
      executor: 'web-http-fallback',
      label: 'Web HTTP 降级检查',
      status: null,
      title: '',
      finalUrl: url,
      consoleErrors: [],
      pageErrors: [message],
      durationMs,
      metrics: { durationMs, renderCheckPerformed: false, fallbackReason: 'Playwright/Chrome 不可用' },
      artifacts: [],
      logs,
      passed: false,
      errorMessage: message,
      score: 0,
    };
  }
}

async function collectPage(
  context: BrowserContext,
  url: string,
  viewport: { width: number; height: number },
  screenshot?: { dir: string; file: string },
) {
  const page: Page = await context.newPage();
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (message: { type: () => string; text: () => string }) => {
    if (message.type() === 'error' && consoleErrors.length < 10) {
      consoleErrors.push(message.text().slice(0, 300));
    }
  });
  page.on('pageerror', (error: Error) => {
    if (pageErrors.length < 10) pageErrors.push(String(error.message || error).slice(0, 300));
  });
  await page.setViewportSize(viewport);
  let status: number | null = null;
  let gotoError: string | undefined;
  try {
    const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15_000 });
    status = response ? response.status() : null;
    await page.waitForTimeout(350);
  } catch (error) {
    gotoError = error instanceof Error ? error.message : '页面打开失败';
  }
  let info = { title: '', scrollWidth: 0, clientWidth: 0, domContentLoadedMs: 0, loadMs: 0, bodyTextLength: 0 };
  try {
    info = await page.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0] as
        | (PerformanceNavigationTiming & { domContentLoadedEventEnd: number; loadEventEnd: number })
        | undefined;
      return {
        title: document.title || '',
        scrollWidth: document.documentElement.scrollWidth || 0,
        clientWidth: document.documentElement.clientWidth || 0,
        domContentLoadedMs: nav ? Math.round(nav.domContentLoadedEventEnd || 0) : 0,
        loadMs: nav ? Math.round(nav.loadEventEnd || nav.domContentLoadedEventEnd || 0) : 0,
        bodyTextLength: document.body?.innerText?.trim().length || 0,
      };
    });
  } catch {
    // page may be closed/blocked
  }
  let screenshotUrl: string | undefined;
  if (screenshot) {
    try {
      fs.mkdirSync(screenshot.dir, { recursive: true });
      const absolute = path.join(screenshot.dir, screenshot.file);
      await page.screenshot({ path: absolute, fullPage: false, animations: 'disabled' });
      screenshotUrl = `/artifacts/${path.basename(screenshot.dir)}/${screenshot.file}`;
    } catch {
      // screenshot is best effort
    }
  }
  const finalUrl = page.url();
  await page.close();
  return { status, gotoError, info, consoleErrors, pageErrors, screenshotUrl, finalUrl, viewport };
}

async function playwrightCheck(
  browser: Browser,
  url: string,
  options: WebCheckOptions,
  started: number,
): Promise<WebCheckResult> {
  const logs: LogEntry[] = [makeLog('info', `Playwright 启动页面检查：${url}（模式：${options.mode === 'functional' ? '功能与标题/控制台' : '多视口 UI 兼容'}）`)];
  const artifactDir = options.artifactDir;
  const artifactBase = options.artifactBase || 'ui';
  let context: BrowserContext | null = null;
  try {
    const allowedUrl = validateTargetUrl(url, { allowLocal: options.allowLocal });
    context = await browser.newContext({
      ignoreHTTPSErrors: true,
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 TestPilotAI/0.1',
    });
    if (options.mode === 'functional') {
      const shot = artifactDir ? { dir: artifactDir, file: `${artifactBase}-functional.png` } : undefined;
      const result = await collectPage(context, url, { width: 1440, height: 900 }, shot);
      if (!result.gotoError) {
        const finalUrl = result.finalUrl;
        try {
          validateTargetUrl(finalUrl, { allowLocal: options.allowLocal });
        } catch {
          return {
            executor: 'web-playwright',
            label: 'Web Playwright 真实检查',
            status: result.status,
            title: result.info.title,
            finalUrl,
            consoleErrors: result.consoleErrors,
            pageErrors: [...result.pageErrors, '页面重定向到未授权目标'],
            durationMs: Date.now() - started,
            metrics: { httpStatus: result.status, redirectedTo: finalUrl },
            artifacts: [],
            logs,
            passed: false,
            errorMessage: '页面重定向到未授权测试目标，已终止',
            score: 0,
          };
        }
      }
      const statusOk = result.status !== null && result.status >= 200 && result.status < 400;
      const reason = result.gotoError
        ? `页面打开失败：${result.gotoError}`
        : !statusOk
          ? `HTTP 状态异常：${result.status ?? '无响应'}`
          : !result.info.title.trim()
            ? '页面标题为空'
            : result.pageErrors.length > 0
              ? `页面未捕获异常：${result.pageErrors[0]}`
              : result.consoleErrors.length > 0
                ? `控制台错误：${result.consoleErrors[0]}`
                : undefined;
      const passed = !reason;
      logs.push(makeLog(statusOk ? 'info' : 'error', `HTTP ${result.status ?? 'N/A'}，标题 "${result.info.title}"，耗时 ${Date.now() - started}ms`));
      if (result.consoleErrors.length) logs.push(makeLog('warn', `捕获 ${result.consoleErrors.length} 条控制台错误`, result.consoleErrors));
      if (result.pageErrors.length) logs.push(makeLog('error', `捕获 ${result.pageErrors.length} 条页面异常`, result.pageErrors));
      if (passed) logs.push(makeLog('success', '功能与可达性检查通过'));
      return {
        executor: 'web-playwright',
        label: 'Web Playwright 真实检查',
        status: result.status,
        title: result.info.title,
        finalUrl: result.finalUrl,
        consoleErrors: result.consoleErrors,
        pageErrors: result.pageErrors,
        durationMs: Date.now() - started,
        metrics: {
          httpStatus: result.status,
          title: result.info.title,
          consoleErrorCount: result.consoleErrors.length,
          pageErrorCount: result.pageErrors.length,
          consoleErrors: result.consoleErrors,
          domContentLoadedMs: result.info.domContentLoadedMs,
          loadMs: result.info.loadMs,
          bodyTextLength: result.info.bodyTextLength,
          finalUrl: result.finalUrl,
          renderCheckPerformed: true,
        },
        artifacts: result.screenshotUrl
          ? [{ type: 'screenshot', name: '功能检查首屏截图', url: result.screenshotUrl, description: '1440×900 真实浏览器截图' }]
          : [],
        logs,
        passed,
        errorMessage: reason,
        score: passed ? 100 : 35,
      };
    }

    // UI 兼容性：桌面 + 移动两个视口真实渲染
    const desktopShot = artifactDir ? { dir: artifactDir, file: `${artifactBase}-ui-desktop.png` } : undefined;
    const desktop = await collectPage(context, url, { width: 1440, height: 900 }, desktopShot);
    const mobile = await collectPage(context, url, { width: 390, height: 844 });
    const views = [desktop, mobile];
    const gotoError = desktop.gotoError || mobile.gotoError;
    const overflowIssues = views
      .filter((view) => view.info.scrollWidth - view.info.clientWidth > 2)
      .map((view) => `${view.viewport.width}px 视口横向溢出 ${view.info.scrollWidth - view.info.clientWidth}px`);
    const pageErrors = views.flatMap((view) => view.pageErrors);
    const statusesOk = views.every((view) => view.status !== null && view.status >= 200 && view.status < 400);
    const reason = gotoError
      ? `页面打开失败：${gotoError}`
      : !statusesOk
        ? `HTTP 状态异常：${views.map((view) => `${view.viewport.width}px=${view.status}`).join(', ')}`
        : !desktop.info.title.trim()
          ? '页面标题为空'
          : pageErrors.length > 0
            ? `渲染异常：${pageErrors[0]}`
            : overflowIssues.length > 0
              ? overflowIssues.join('；')
              : undefined;
    const passed = !reason;
    logs.push(makeLog('info', `已检查视口：1440×900、390×844；标题 "${desktop.info.title}"`));
    if (overflowIssues.length) logs.push(makeLog('warn', overflowIssues.join('；')));
    if (passed) logs.push(makeLog('success', '多视口真实渲染检查通过'));
    const artifacts: WebCheckResult['artifacts'] = [];
    if (desktop.screenshotUrl) {
      artifacts.push({ type: 'screenshot', name: '桌面视口截图', url: desktop.screenshotUrl, description: '1440×900' });
    }
    return {
      executor: 'web-playwright',
      label: 'Web Playwright 真实检查',
      status: desktop.status,
      title: desktop.info.title,
      finalUrl: desktop.finalUrl,
      consoleErrors: desktop.consoleErrors,
      pageErrors,
      durationMs: Date.now() - started,
      metrics: {
        httpStatus: desktop.status,
        title: desktop.info.title,
        viewportsChecked: ['1440x900', '390x844'],
        overflowIssues,
        consoleErrorCount: desktop.consoleErrors.length + mobile.consoleErrors.length,
        renderCheckPerformed: true,
        desktop: {
          scrollWidth: desktop.info.scrollWidth,
          clientWidth: desktop.info.clientWidth,
          domContentLoadedMs: desktop.info.domContentLoadedMs,
        },
        mobile: {
          scrollWidth: mobile.info.scrollWidth,
          clientWidth: mobile.info.clientWidth,
        },
      },
      artifacts,
      logs,
      passed,
      errorMessage: reason,
      score: passed ? 100 : 55,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Playwright 检查失败';
    logs.push(makeLog('error', message));
    return {
      executor: 'web-playwright',
      label: 'Web Playwright 真实检查',
      status: null,
      title: '',
      finalUrl: url,
      consoleErrors: [],
      pageErrors: [message],
      durationMs: Date.now() - started,
      metrics: { renderCheckPerformed: false },
      artifacts: [],
      logs,
      passed: false,
      errorMessage: message,
      score: 0,
    };
  } finally {
    if (context) await context.close().catch(() => undefined);
  }
}

/** 创建一个可复用的 Web 检查会话：懒启动浏览器，失败时自动降级 HTTP 检查 */
export function createWebSession(): WebSession {
  let browser: Browser | null = null;
  let launchPromise: Promise<Browser | null> | null = null;

  async function getBrowser(): Promise<Browser | null> {
    if (browser) return browser;
    if (!launchPromise) {
      launchPromise = (async () => {
        try {
          let playwright: PlaywrightModule;
          try {
            playwright = (await import('playwright-core')) as PlaywrightModule;
          } catch {
            return null;
          }
          const executablePath = findChromePath();
          const launchOptions: Record<string, unknown> = {
            headless: true,
            args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
          };
          if (executablePath) launchOptions.executablePath = executablePath;
          else launchOptions.channel = 'chrome';
          const instance = await playwright.chromium.launch(launchOptions);
          browser = instance;
          return instance;
        } catch {
          return null;
        }
      })();
    }
    return launchPromise;
  }

  return {
    async check(url, options) {
      const started = Date.now();
      const instance = await getBrowser();
      if (!instance) return httpFallback(url, options, started);
      try {
        return await playwrightCheck(instance, url, options, started);
      } catch (error) {
        // 浏览器进程异常时退回真实 HTTP 检查
        const fallback = await httpFallback(url, options, started);
        fallback.logs.unshift(
          makeLog('warn', `Playwright 执行异常（${error instanceof Error ? error.message : '未知'}），使用 HTTP 降级`),
        );
        return fallback;
      }
    },
    async close() {
      const instance = browser || (launchPromise ? await launchPromise.catch(() => null) : null);
      browser = null;
      if (instance) await instance.close().catch(() => undefined);
    },
  };
}

export async function previewWebTarget(url: string, options: WebCheckOptions): Promise<WebCheckResult> {
  const session = createWebSession();
  try {
    return await session.check(url, options);
  } finally {
    await session.close();
  }
}

export function summarizeTargetForLog(value: unknown): string {
  return truncateJson(value, 500);
}
