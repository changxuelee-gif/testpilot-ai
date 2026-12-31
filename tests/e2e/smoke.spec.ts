import { expect, test, type Page } from '@playwright/test';

const DEMO_EMAIL = 'demo@aitest.local';
const DEMO_PASSWORD = 'Demo12345!';
const VIEWER_PASSWORD = 'Demo12345!';

async function login(page: Page, email: string, password: string) {
  // 预先写入仅必要 Cookie 同意，避免底部授权横幅遮挡控制台操作
  await page.context().addCookies([{ name: 'tp_consent', value: 'essential', domain: 'localhost', path: '/' }]);
  await page.goto('/login');
  await page.getByLabel('邮箱').fill(email);
  await page.getByLabel('密码').fill(password);
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 30_000 });
}

test.describe('公开官网、SEO 与静态资产', () => {
  test('首页 SEO 标签、H1、JSON-LD 与 sitemap/robots/manifest/llms/OG 资源', async ({ page, request }) => {
    await page.goto('/');
    await expect(page).toHaveTitle('AI测试平台_APP网站小程序自动化测试与质量报告｜TestPilot AI');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('一个平台，完成多端 AI 测试与质量闭环');
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /一站式AI测试平台/);
    await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute('content', 'TestPilot AI');
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /\/og-cover\.png/);
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');
    const html = await page.content();
    expect(html).toContain('SoftwareApplication');
    expect(html).toContain('applicationCategory');
    // 首页链接至功能/方案页与文档
    expect(await page.locator('a[href="/features/ai-case-generation"]').count()).toBeGreaterThan(0);
    expect(await page.locator('a[href="/solutions/ci-cd-testing"]').count()).toBeGreaterThan(0);
    expect(await page.locator('a[href="/docs"]').count()).toBeGreaterThan(0);

    const sitemap = await request.get('/sitemap.xml');
    expect(sitemap.status()).toBe(200);
    const sitemapText = await sitemap.text();
    expect(sitemapText).toContain('/features/ai-case-generation');
    expect(sitemapText).toContain('/docs');
    expect(sitemapText).not.toContain('/dashboard');

    const origin = new URL(page.url()).origin;
    const robots = await request.get('/robots.txt');
    expect(robots.status()).toBe(200);
    const robotsText = await robots.text();
    expect(robotsText).toContain('Disallow: /api/');
    expect(robotsText).toContain('Disallow: /dashboard/');
    expect(robotsText).toContain(`Sitemap: ${origin}/sitemap.xml`);

    const manifest = await request.get('/manifest.webmanifest');
    expect(manifest.status()).toBe(200);
    const manifestJson = await manifest.json();
    expect(manifestJson.name).toBe('TestPilot AI 多端测试平台');
    expect(manifestJson.short_name).toBe('TestPilot');
    expect(manifestJson.start_url).toBe('/dashboard');
    expect(manifestJson.display).toBe('standalone');

    const llms = await request.get('/llms.txt');
    expect(llms.status()).toBe(200);
    expect(await llms.text()).toContain('TestPilot AI');

    const og = await request.get('/og-cover.png');
    expect(og.status()).toBe(200);
    expect(og.headers()['content-type']).toContain('image/png');
  });

  test('FAQ 页面包含 5 组问答与 FAQPage 结构化数据，博客文章带 TechArticle', async ({ page }) => {
    await page.goto('/faq');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    for (const question of ['支持哪些应用？', 'AI 能否自动生成测试用例？', '是否支持 CI/CD？', '报告包含什么？', '能否同步缺陷？']) {
      await expect(page.getByText(question, { exact: false }).first()).toBeVisible();
    }
    expect(await page.content()).toContain('FAQPage');

    await page.goto('/blog/api-testing-checklist');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.content()).toContain('TechArticle');
    expect(await page.locator('a[href="/docs"]').count()).toBeGreaterThan(0);
  });
});

test.describe('认证与访问控制', () => {
  test('未登录访问控制台重定向登录页，错误密码有明确提示', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login/);

    await page.getByLabel('邮箱').fill(DEMO_EMAIL);
    await page.getByLabel('密码').fill('WrongPassword123!');
    await page.getByRole('button', { name: '登录', exact: true }).click();
    await expect(page.getByRole('alert').filter({ hasText: '邮箱或密码错误' })).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test('VIEWER 可查看看板但无法进入新建用例页面', async ({ page }) => {
    await login(page, 'viewer@aitest.local', VIEWER_PASSWORD);
    await expect(page.getByRole('heading', { name: '质量看板' })).toBeVisible();
    await page.goto('/cases/new');
    await expect(page.getByText('当前角色为只读成员，无法创建或修改测试用例')).toBeVisible();
  });
});

test.describe('核心控制台流程', () => {
  test('演示账号登录后浏览看板、任务、报告与缺陷，并验证公开分享报告', async ({ page, browser }) => {
    await login(page, DEMO_EMAIL, DEMO_PASSWORD);
    await expect(page.getByRole('heading', { name: '质量看板' })).toBeVisible();
    await expect(page.getByText('质量分', { exact: false }).first()).toBeVisible();
    await expect(page.getByText('通过率', { exact: false }).first()).toBeVisible();
    await expect(page.getByText('未关闭缺陷', { exact: false }).first()).toBeVisible();

    // 侧栏导航到各核心模块
    await page.getByRole('link', { name: '测试任务' }).first().click();
    await expect(page).toHaveURL(/\/tasks/);
    await expect(page.getByRole('heading', { name: /测试任务/ }).first()).toBeVisible();

    await page.getByRole('link', { name: '质量报告' }).first().click();
    await expect(page).toHaveURL(/\/reports/);
    await expect(page.getByRole('heading', { name: '测试报告' })).toBeVisible();
    await page.getByRole('link', { name: '查看' }).first().click();
    await expect(page).toHaveURL(/\/reports\/[a-z0-9]+/);
    await expect(page.getByText('五类测试分类得分')).toBeVisible();
    await expect(page.getByText('导出 HTML').first()).toBeVisible();

    // 通过已登录会话获取当前报告的分享 Token，并在无登录上下文验证只读访问
    const reportId = page.url().split('/reports/')[1]?.split('?')[0];
    expect(reportId).toBeTruthy();
    const apiResponse = await page.request.get('/api/reports?pageSize=100');
    expect(apiResponse.ok()).toBe(true);
    const apiJson = (await apiResponse.json()) as { data: Array<{ id: string; shareToken: string }> };
    const reportRow = apiJson.data.find((item) => item.id === reportId);
    expect(reportRow?.shareToken).toBeTruthy();

    const guestContext = await browser.newContext({ baseURL: new URL(page.url()).origin });
    const guestPage = await guestContext.newPage();
    await guestPage.goto(`/share/report/${reportRow?.shareToken}`);
    await expect(guestPage.getByText('公开报告')).toBeVisible();
    await expect(guestPage.getByText('五类测试分类得分')).toBeVisible();
    await expect(guestPage.getByRole('heading', { name: /质量看板/ })).toHaveCount(0);
    await guestContext.close();

    // 缺陷中心
    await page.goto('/defects');
    await expect(page.getByRole('heading', { name: '缺陷管理' })).toBeVisible();
    expect(await page.locator('a[href^="/defects/"]').count()).toBeGreaterThan(0);

    // 设备资源与集成中心
    await page.goto('/devices');
    await expect(page.getByRole('heading', { name: '设备资源' })).toBeVisible();
    await expect(page.getByText('模拟执行器').first()).toBeVisible();

    await page.goto('/integrations');
    await expect(page.getByRole('heading', { name: '集成中心' })).toBeVisible();
  });

  test('AI 生成用例草案：输入需求后可审核勾选（不写入数据库）', async ({ page }) => {
    await login(page, DEMO_EMAIL, DEMO_PASSWORD);
    await page.goto('/cases/new?mode=ai');
    await expect(page.getByText('AI 用例生成')).toBeVisible();
    await page.getByRole('button', { name: '填入示例需求' }).click();
    await page.getByRole('button', { name: /生成用例草案/ }).click();
    await expect(page.getByText(/来源：本地规则引擎/)).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText('审核与编辑草案')).toBeVisible();
    await expect(page.getByRole('button', { name: '全选', exact: true })).toBeVisible();
    const checkboxCount = await page.locator('input[type="checkbox"]').count();
    // 1 个“调用大模型”开关 + 至少 5 条草案勾选框
    expect(checkboxCount).toBeGreaterThanOrEqual(6);
  });

  test('新建任务三步向导可推进到环境确认并展示配置摘要', async ({ page }) => {
    await login(page, DEMO_EMAIL, DEMO_PASSWORD);
    await page.goto('/tasks/new');
    await expect(page.getByRole('heading', { name: '选择应用与用例' })).toBeVisible();
    await page.locator('#wizard-app').selectOption({ index: 1 });
    await page.getByRole('button', { name: '全选当前列表' }).click();
    await page.getByRole('button', { name: /下一步/ }).click();
    await expect(page.getByRole('heading', { name: '测试类型与执行策略' })).toBeVisible();
    await expect(page.getByText('可同时选择五类测试', { exact: false })).toBeVisible();
    await page.getByRole('button', { name: /下一步/ }).click();
    await expect(page.getByRole('heading', { name: '环境确认' })).toBeVisible();
    await expect(page.getByRole('heading', { name: '配置摘要' })).toBeVisible();
    await expect(page.getByRole('button', { name: /创建并开始测试/ })).toBeVisible();
  });

  test('看板与报告在 375 / 768 / 1440 宽度下无页面级横向溢出', async ({ page }) => {
    await login(page, DEMO_EMAIL, DEMO_PASSWORD);
    for (const width of [375, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const path of ['/dashboard', '/reports', '/defects', '/devices']) {
        await page.goto(path);
        await page.waitForLoadState('networkidle');
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow, `${path} @ ${width}px 出现横向溢出 ${overflow}px`).toBeLessThanOrEqual(1);
      }
    }
  });
});
