import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// 路由模块共同依赖 lib/auth/context，其中使用了 React 18.3 实验性 cache()；
// Node 测试环境中的 react 运行时未提供该导出，这里降级为恒等包装以复用真实路由处理器。
vi.mock('react', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('react');
  return {
    ...actual,
    cache: <T,>(fn: T) => fn,
    default: (actual as { default?: unknown }).default ?? actual,
  };
});

import { prisma } from '@/lib/db/prisma';
import { signSessionToken } from '@/lib/auth/session';
import { decryptJson, encryptJson } from '@/lib/security/crypto';
import { POST as loginPOST } from '@/app/api/auth/login/route';
import { POST as registerPOST } from '@/app/api/auth/register/route';
import { GET as projectsGET } from '@/app/api/projects/route';
import { GET as projectDetailGET } from '@/app/api/projects/[id]/route';
import { GET as tasksGET, POST as tasksPOST } from '@/app/api/tasks/route';
import { GET as taskDetailGET } from '@/app/api/tasks/[id]/route';
import { GET as shareReportGET } from '@/app/api/share/reports/[token]/route';
import { GET as shareReportExportGET } from '@/app/api/share/reports/[token]/export/route';
import { POST as ciTasksPOST } from '@/app/api/ci/tasks/route';
import { POST as defectsPOST } from '@/app/api/defects/route';
import { GET as defectDetailGET } from '@/app/api/defects/[id]/route';

const ORIGIN = 'http://localhost:3000';

interface SeedContext {
  demoUserId: string;
  viewerUserId: string;
  otherUserId: string;
  mainTeamId: string;
  otherTeamId: string;
  otherProjectId: string;
  otherProjectName: string;
  demoProjectId: string;
  demoProjectName: string;
  ciToken: string;
  demoTaskId: string;
  otherTaskId: string;
  otherDefectId: string;
  reportId: string;
  shareToken: string;
  webhookIntegration: { id: string; configEncryptedJson: string; lastStatus: string | null; lastMessage: string | null; lastUsedAt: Date | null };
  demoCookie: string;
  viewerCookie: string;
  otherCookie: string;
}

let ctx: SeedContext;
let registeredUserId: string | null = null;
let registeredTeamId: string | null = null;
let temporaryOtherTaskId: string | null = null;
const TEST_EMAIL = `qa-access-${Date.now()}@aitest.local`;
const TEST_PASSWORD = 'AccessTest123!';

async function cookieFor(userId: string, teamId: string, email: string, name: string) {
  const token = await signSessionToken({ userId, teamId, email, name });
  return `tp_session=${token}`;
}

function getRequest(path: string, cookie?: string) {
  const headers: Record<string, string> = {};
  if (cookie) headers.cookie = cookie;
  return new Request(`${ORIGIN}${path}`, { method: 'GET', headers });
}

function writeRequest(path: string, body: unknown, cookie?: string, extraHeaders: Record<string, string> = {}) {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    origin: ORIGIN,
    ...extraHeaders,
  };
  if (cookie) headers.cookie = cookie;
  return new Request(`${ORIGIN}${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
}

beforeAll(async () => {
  const demoUser = await prisma.user.findUniqueOrThrow({ where: { email: 'demo@aitest.local' } });
  const viewerUser = await prisma.user.findUniqueOrThrow({ where: { email: 'viewer@aitest.local' } });
  const otherUser = await prisma.user.findUniqueOrThrow({ where: { email: 'other@aitest.local' } });
  const demoMembership = await prisma.membership.findFirstOrThrow({ where: { userId: demoUser.id } });
  const viewerMembership = await prisma.membership.findFirstOrThrow({ where: { userId: viewerUser.id } });
  const otherMembership = await prisma.membership.findFirstOrThrow({ where: { userId: otherUser.id } });
  const demoProject = await prisma.project.findFirstOrThrow({ where: { teamId: demoMembership.teamId, key: 'MALL' } });
  const otherProject = await prisma.project.findFirstOrThrow({ where: { teamId: otherMembership.teamId } });
  const reportCandidates = await prisma.report.findMany({
    where: { projectId: demoProject.id },
    orderBy: { createdAt: 'desc' },
    take: 20,
  });
  const report = reportCandidates.find((item) => Boolean(item.shareToken));
  if (!report) throw new Error('种子数据缺少带 shareToken 的演示报告');
  const demoTask = await prisma.testTask.findFirstOrThrow({ where: { projectId: demoProject.id } });
  const otherApp = await prisma.application.findFirstOrThrow({ where: { projectId: otherProject.id } });
  const otherDefect = await prisma.defect.findFirstOrThrow({ where: { projectId: otherProject.id } });
  // 隔离团队种子没有任务，这里临时创建一条用于验证跨团队任务详情不可读取
  const otherTask = await prisma.testTask.create({
    data: {
      projectId: otherProject.id,
      applicationId: otherApp.id,
      creatorId: otherUser.id,
      name: '[测试] 隔离团队临时任务',
      typesJson: JSON.stringify(['FUNCTIONAL']),
      status: 'COMPLETED',
    },
  });
  temporaryOtherTaskId = otherTask.id;
  const webhook = await prisma.integration.findFirstOrThrow({
    where: { projectId: demoProject.id, type: 'WEBHOOK', enabled: true },
  });

  ctx = {
    demoUserId: demoUser.id,
    viewerUserId: viewerUser.id,
    otherUserId: otherUser.id,
    mainTeamId: demoMembership.teamId,
    otherTeamId: otherMembership.teamId,
    otherProjectId: otherProject.id,
    otherProjectName: otherProject.name,
    demoProjectId: demoProject.id,
    demoProjectName: demoProject.name,
    ciToken: demoProject.ciToken || '',
    demoTaskId: demoTask.id,
    otherTaskId: otherTask.id,
    otherDefectId: otherDefect.id,
    reportId: report.id,
    shareToken: report.shareToken as string,
    webhookIntegration: {
      id: webhook.id,
      configEncryptedJson: webhook.configEncryptedJson,
      lastStatus: webhook.lastStatus,
      lastMessage: webhook.lastMessage,
      lastUsedAt: webhook.lastUsedAt,
    },
    demoCookie: await cookieFor(demoUser.id, demoMembership.teamId, demoUser.email, demoUser.name),
    viewerCookie: await cookieFor(viewerUser.id, viewerMembership.teamId, viewerUser.email, viewerUser.name),
    otherCookie: await cookieFor(otherUser.id, otherMembership.teamId, otherUser.email, otherUser.name),
  };
});

afterAll(async () => {
  if (temporaryOtherTaskId) {
    await prisma.testTask.delete({ where: { id: temporaryOtherTaskId } }).catch(() => undefined);
  }
  if (ctx?.webhookIntegration) {
    await prisma.integration
      .update({
        where: { id: ctx.webhookIntegration.id },
        data: {
          configEncryptedJson: ctx.webhookIntegration.configEncryptedJson,
          lastStatus: ctx.webhookIntegration.lastStatus,
          lastMessage: ctx.webhookIntegration.lastMessage,
          lastUsedAt: ctx.webhookIntegration.lastUsedAt,
        },
      })
      .catch(() => undefined);
  }
  if (registeredUserId) {
    await prisma.auditLog.deleteMany({ where: { actorId: registeredUserId } }).catch(() => undefined);
    if (registeredTeamId) {
      await prisma.team.delete({ where: { id: registeredTeamId } }).catch(() => undefined);
    }
    await prisma.user.delete({ where: { id: registeredUserId } }).catch(() => undefined);
  }
  await prisma.$disconnect();
});

describe('认证与会话', () => {
  it('错误密码登录返回 401 INVALID_CREDENTIALS', async () => {
    const response = await loginPOST(
      new Request(`${ORIGIN}/api/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: ORIGIN },
        body: JSON.stringify({ email: 'demo@aitest.local', password: 'WrongPassword123!' }),
      }),
    );
    expect(response.status).toBe(401);
    const body = await response.json();
    expect(body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('演示账号登录成功并签发 HttpOnly 会话 Cookie', async () => {
    const response = await loginPOST(
      new Request(`${ORIGIN}/api/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: ORIGIN },
        body: JSON.stringify({ email: 'demo@aitest.local', password: 'Demo12345!' }),
      }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('set-cookie')).toContain('tp_session=');
    expect(response.headers.get('set-cookie')?.toLowerCase()).toContain('httponly');
    const body = await response.json();
    expect(body.data.user.email).toBe('demo@aitest.local');
    expect(body.data.role).toBe('OWNER');
  });

  it('注册新用户创建团队并自动登录，可随后用密码登录', async () => {
    const response = await registerPOST(
      new Request(`${ORIGIN}/api/auth/register`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: ORIGIN },
        body: JSON.stringify({ name: '访问测试员', email: TEST_EMAIL, password: TEST_PASSWORD, teamName: '访问隔离测试团队' }),
      }),
    );
    expect(response.status).toBe(201);
    const body = await response.json();
    registeredUserId = body.data.user.id;
    registeredTeamId = body.data.team.id;
    expect(body.data.team.name).toBe('访问隔离测试团队');
    expect(response.headers.get('set-cookie')).toContain('tp_session=');

    const login = await loginPOST(
      new Request(`${ORIGIN}/api/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: ORIGIN },
        body: JSON.stringify({ email: TEST_EMAIL, password: TEST_PASSWORD }),
      }),
    );
    expect(login.status).toBe(200);
    expect((await login.json()).data.team.id).toBe(registeredTeamId);
  });

  it('未登录访问项目列表返回 401', async () => {
    const response = await projectsGET(getRequest('/api/projects'));
    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe('UNAUTHORIZED');
  });
});

describe('多租户隔离与 RBAC', () => {
  it('列表返回 {data,total,page,pageSize} 且仅包含当前团队项目', async () => {
    const response = await projectsGET(getRequest('/api/projects', ctx.demoCookie));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(Array.isArray(body.data)).toBe(true);
    expect(typeof body.total).toBe('number');
    expect(body.page).toBe(1);
    expect(typeof body.pageSize).toBe('number');
    const ids = body.data.map((item: { id: string }) => item.id);
    expect(ids).toContain(ctx.demoProjectId);
    expect(ids).not.toContain(ctx.otherProjectId);
  });

  it('无法读取其他团队项目详情（404）且不能通过请求参数越权', async () => {
    const response = await projectDetailGET(getRequest(`/api/projects/${ctx.otherProjectId}`, ctx.demoCookie), {
      params: { id: ctx.otherProjectId },
    });
    expect(response.status).toBe(404);
    expect(await response.text()).not.toContain(ctx.otherProjectName);
  });

  it('无法读取其他团队测试任务详情（404）', async () => {
    const response = await taskDetailGET(getRequest(`/api/tasks/${ctx.otherTaskId}`, ctx.demoCookie), {
      params: { id: ctx.otherTaskId },
    });
    expect(response.status).toBe(404);
  });

  it('无法读取其他团队缺陷详情（404）', async () => {
    const response = await defectDetailGET(getRequest(`/api/defects/${ctx.otherDefectId}`, ctx.demoCookie), {
      params: { id: ctx.otherDefectId },
    });
    expect(response.status).toBe(404);
    expect(await response.text()).not.toContain(ctx.otherProjectName);
  });

  it('任务列表仅返回当前团队数据', async () => {
    const response = await tasksGET(getRequest('/api/tasks', ctx.otherCookie));
    expect(response.status).toBe(200);
    const body = await response.json();
    const ids = body.data.map((item: { id: string }) => item.id);
    expect(ids).toContain(ctx.otherTaskId);
    expect(ids).not.toContain(ctx.demoTaskId);
  });

  it('VIEWER 可以读取但写操作返回 403 FORBIDDEN', async () => {
    const read = await projectsGET(getRequest('/api/projects', ctx.viewerCookie));
    expect(read.status).toBe(200);

    const write = await tasksPOST(
      writeRequest(
        '/api/tasks',
        {
          projectId: ctx.demoProjectId,
          applicationId: 'not-important-auth-runs-first',
          name: 'VIEWER 不应创建成功',
          types: ['FUNCTIONAL'],
          caseIds: ['x'],
        },
        ctx.viewerCookie,
      ),
    );
    expect(write.status).toBe(403);
    expect((await write.json()).error.code).toBe('FORBIDDEN');
  });

  it('跨站写请求被 CSRF 防护拦截', async () => {
    const response = await tasksPOST(
      writeRequest('/api/tasks', {}, ctx.demoCookie, { 'sec-fetch-site': 'cross-site', origin: 'https://evil.example.com' }),
    );
    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe('CSRF_BLOCKED');
  });

  it('未登录写请求返回 401', async () => {
    const response = await tasksPOST(writeRequest('/api/tasks', {}));
    expect(response.status).toBe(401);
  });
});

describe('报告分享与导出边界', () => {
  it('分享链接无需登录即可只读访问，且只包含该报告所属项目数据', async () => {
    const response = await shareReportGET(getRequest(`/api/share/reports/${ctx.shareToken}`), {
      params: { token: ctx.shareToken },
    });
    expect(response.status).toBe(200);
    const text = await response.text();
    expect(text).toContain(ctx.reportId);
    expect(text).toContain(ctx.demoProjectName);
    expect(text).not.toContain(ctx.otherProjectName);
    expect(text).not.toContain(ctx.otherProjectId);
    expect(text).not.toContain('demo@aitest.local');
  });

  it('无效分享 Token 返回 404', async () => {
    const response = await shareReportGET(getRequest('/api/share/reports/not-a-real-token'), {
      params: { token: 'not-a-real-token' },
    });
    expect(response.status).toBe(404);
  });

  it('分享报告支持 JSON 与 HTML 导出（附件下载头）', async () => {
    const jsonResponse = await shareReportExportGET(
      getRequest(`/api/share/reports/${ctx.shareToken}/export?format=json`),
      { params: { token: ctx.shareToken } },
    );
    expect(jsonResponse.status).toBe(200);
    expect(jsonResponse.headers.get('content-disposition')).toContain('attachment');
    expect(jsonResponse.headers.get('content-disposition')).toContain('.json');
    const payload = await jsonResponse.json();
    expect(payload.reportId).toBe(ctx.reportId);
    expect(payload.project.id).toBe(ctx.demoProjectId);
    expect(payload.summary).toBeTruthy();

    const htmlResponse = await shareReportExportGET(
      getRequest(`/api/share/reports/${ctx.shareToken}/export?format=html`),
      { params: { token: ctx.shareToken } },
    );
    expect(htmlResponse.status).toBe(200);
    expect(htmlResponse.headers.get('content-type')).toContain('text/html');
    expect(htmlResponse.headers.get('content-disposition')).toContain('.html');
    const html = await htmlResponse.text();
    expect(html).toContain('TestPilot');
    expect(html).not.toContain(ctx.otherProjectName);

    const badResponse = await shareReportExportGET(
      getRequest(`/api/share/reports/${ctx.shareToken}/export?format=xml`),
      { params: { token: ctx.shareToken } },
    );
    expect(badResponse.status).toBe(400);
  });
});

describe('CI Token 鉴权', () => {
  it('无 Token 或错误 Token 调用 CI 接口返回 401', async () => {
    const missing = await ciTasksPOST(
      new Request(`${ORIGIN}/api/ci/tasks`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ applicationId: 'x' }),
      }),
    );
    expect(missing.status).toBe(401);

    const invalid = await ciTasksPOST(
      new Request(`${ORIGIN}/api/ci/tasks`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer tp_live_invalid_token' },
        body: JSON.stringify({ applicationId: 'x' }),
      }),
    );
    expect(invalid.status).toBe(401);
  });

  it('有效项目 Token 通过鉴权，非法应用返回 400 且不会创建任务', async () => {
    const before = await prisma.testTask.count({ where: { projectId: ctx.demoProjectId } });
    const response = await ciTasksPOST(
      new Request(`${ORIGIN}/api/ci/tasks`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${ctx.ciToken}` },
        body: JSON.stringify({ applicationId: 'non-existent-app' }),
      }),
    );
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error.code).toBe('BAD_REQUEST');
    const after = await prisma.testTask.count({ where: { projectId: ctx.demoProjectId } });
    expect(after).toBe(before);
  });

  it('CI Token 不能跨项目指定其他 projectId', async () => {
    const response = await ciTasksPOST(
      new Request(`${ORIGIN}/api/ci/tasks`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${ctx.ciToken}` },
        body: JSON.stringify({ projectId: ctx.otherProjectId, applicationId: 'x' }),
      }),
    );
    expect(response.status).toBe(400);
  });
});

describe('缺陷同步失败不影响平台内缺陷保存', () => {
  it('外部 Webhook 不可达时缺陷仍保存并记录 syncError', async () => {
    expect(ctx.ciToken).toBeTruthy();

    // 临时将演示 Webhook 指向本机不可达端口，模拟外部系统故障
    const brokenConfig = {
      ...decryptJson<Record<string, unknown>>(ctx.webhookIntegration.configEncryptedJson),
      url: 'http://127.0.0.1:9/unreachable-webhook',
      allowLocal: true,
      syncDefects: true,
    };
    await prisma.integration.update({
      where: { id: ctx.webhookIntegration.id },
      data: { configEncryptedJson: encryptJson(brokenConfig, 'integrations'), enabled: true },
    });

    const title = `[自动化测试] 外部同步失败仍应保存 ${Date.now()}`;
    let defectId: string | null = null;
    try {
      const response = await defectsPOST(
        writeRequest(
          '/api/defects',
          {
            projectId: ctx.demoProjectId,
            title,
            description: '用于验证外部缺陷同步失败不会回滚平台内缺陷',
            severity: 'HIGH',
            sync: true,
          },
          ctx.demoCookie,
        ),
      );
      expect(response.status).toBe(201);
      const body = await response.json();
      expect(body.data.title).toBe(title);
      expect(body.data.sync.attempted).toBe(true);
      expect(body.data.sync.success).toBe(false);
      expect(body.data.syncError).toBeTruthy();
      defectId = body.data.id;

      const persisted = await prisma.defect.findUnique({ where: { id: defectId as string } });
      expect(persisted).not.toBeNull();
      expect(persisted?.title).toBe(title);
      expect(persisted?.status).toBe('OPEN');
      expect(persisted?.syncError).toBeTruthy();
    } finally {
      if (defectId) {
        await prisma.defect.delete({ where: { id: defectId } }).catch(() => undefined);
        await prisma.auditLog.deleteMany({ where: { target: `defect:${defectId}` } }).catch(() => undefined);
      }
      await prisma.integration
        .update({
          where: { id: ctx.webhookIntegration.id },
          data: {
            configEncryptedJson: ctx.webhookIntegration.configEncryptedJson,
            lastStatus: ctx.webhookIntegration.lastStatus,
            lastMessage: ctx.webhookIntegration.lastMessage,
            lastUsedAt: ctx.webhookIntegration.lastUsedAt,
          },
        })
        .catch(() => undefined);
    }
  });
});
