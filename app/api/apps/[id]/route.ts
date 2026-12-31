import { prisma } from '@/lib/db/prisma';
import { handle, ok, badRequest, notFound } from '@/lib/api/http';
import { requireAuth, getProjectForTeam } from '@/lib/auth/context';
import { writeAudit } from '@/lib/audit';
import { validateTargetUrl } from '@/lib/security/url-guard';
import { appInputSchema, parseConfig, resolveOpenApiConfig } from '@/lib/app-config';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function loadApp(appId: string, teamId: string) {
  const app = await prisma.application.findFirst({
    where: { id: appId, project: { teamId } },
    include: { project: { select: { id: true, name: true, key: true, teamId: true } } },
  });
  if (!app) throw notFound('应用不存在或不属于当前团队');
  return app;
}

export async function GET(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const auth = await requireAuth(request);
    const app = await loadApp(params.id, auth.teamId);
    const [cases, tasks, tasksByStatus] = await Promise.all([
      prisma.testCase.count({ where: { applicationId: app.id } }),
      prisma.testTask.count({ where: { applicationId: app.id } }),
      prisma.testTask.groupBy({ by: ['status'], where: { applicationId: app.id }, _count: true }),
    ]);
    const config = parseConfig(app.configJson);
    return ok({
      id: app.id,
      name: app.name,
      platform: app.platform,
      baseUrl: app.baseUrl,
      packageUrl: app.packageUrl,
      packageName: app.packageName,
      packageSize: app.packageSize,
      repository: app.repository,
      requirementText: app.requirementText,
      status: app.status,
      config,
      allowLocal: Boolean(config.allowLocal),
      openapi: config.openapi ?? null,
      project: { id: app.project.id, name: app.project.name, key: app.project.key },
      counts: {
        cases,
        tasks,
        tasksByStatus: Object.fromEntries(tasksByStatus.map((row) => [row.status, row._count])),
      },
      createdAt: app.createdAt.toISOString(),
      updatedAt: app.updatedAt.toISOString(),
    });
  });
}

const patchSchema = appInputSchema.omit({ projectId: true }).partial();

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const auth = await requireAuth(request, { permission: 'asset.write' });
    const app = await loadApp(params.id, auth.teamId);
    const body = patchSchema.parse(await request.json());
    const currentConfig = parseConfig(app.configJson);
    const allowLocal = body.allowLocal !== undefined ? body.allowLocal : Boolean(currentConfig.allowLocal);

    const baseUrl = body.baseUrl !== undefined ? body.baseUrl?.trim() || null : app.baseUrl;
    if (baseUrl) validateTargetUrl(baseUrl, { allowLocal });
    if (body.platform !== undefined && body.platform === 'WEB' && !baseUrl) {
      throw badRequest('Web 应用需要填写目标 URL');
    }

    const openapi = await resolveOpenApiConfig({
      openapiUrl: body.openapiUrl,
      openapiContent: body.openapiContent,
      allowLocal,
    });

    const nextConfig = { ...currentConfig, ...(body.config ?? {}) };
    if (body.allowLocal === true) nextConfig.allowLocal = true;
    if (body.allowLocal === false) delete nextConfig.allowLocal;
    if (openapi) nextConfig.openapi = openapi;
    if (body.openapiUrl === '' || body.openapiContent === '') {
      // 显式传空字符串时保留原解析结果，不误删
    }

    const updated = await prisma.application.update({
      where: { id: app.id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.platform !== undefined ? { platform: body.platform } : {}),
        ...(body.baseUrl !== undefined ? { baseUrl } : {}),
        ...(body.packageUrl !== undefined ? { packageUrl: body.packageUrl?.trim() || null } : {}),
        ...(body.packageName !== undefined ? { packageName: body.packageName?.trim() || null } : {}),
        ...(body.packageSize !== undefined ? { packageSize: body.packageSize ?? null } : {}),
        ...(body.repository !== undefined ? { repository: body.repository?.trim() || null } : {}),
        ...(body.requirementText !== undefined ? { requirementText: body.requirementText?.trim() || null } : {}),
        configJson: JSON.stringify(nextConfig),
      },
    });
    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: 'application.updated',
      target: `application:${app.id}`,
      metadata: { fields: Object.keys(body) },
    });
    return ok({
      id: updated.id,
      name: updated.name,
      platform: updated.platform,
      baseUrl: updated.baseUrl,
      packageUrl: updated.packageUrl,
      packageName: updated.packageName,
      packageSize: updated.packageSize,
      repository: updated.repository,
      requirementText: updated.requirementText,
      config: nextConfig,
      allowLocal: Boolean(nextConfig.allowLocal),
      openapi: nextConfig.openapi ?? null,
      updatedAt: updated.updatedAt.toISOString(),
    });
  });
}

export async function DELETE(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const auth = await requireAuth(request, { permission: 'asset.delete' });
    const app = await loadApp(params.id, auth.teamId);
    await prisma.application.delete({ where: { id: app.id } });
    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: 'application.deleted',
      target: `application:${app.id}`,
      metadata: { name: app.name, platform: app.platform, projectId: app.projectId },
    });
    return ok({ deleted: true, id: app.id });
  });
}
