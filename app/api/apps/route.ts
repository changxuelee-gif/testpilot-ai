import { prisma } from '@/lib/db/prisma';
import { handle, list, ok, badRequest, getPagination } from '@/lib/api/http';
import { requireAuth, getProjectForTeam } from '@/lib/auth/context';
import { writeAudit } from '@/lib/audit';
import { validateTargetUrl } from '@/lib/security/url-guard';
import { appInputSchema, parseConfig, resolveOpenApiConfig } from '@/lib/app-config';
import { assertQuota } from '@/lib/billing/quota';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return handle(async () => {
    const auth = await requireAuth(request);
    const { page, pageSize, skip, take, url } = getPagination(request, { page: 1, pageSize: 20 });
    const projectId = url.searchParams.get('projectId');
    const platform = url.searchParams.get('platform');
    const keyword = url.searchParams.get('q')?.trim();

    if (projectId) await getProjectForTeam(projectId, auth.teamId);

    const where = {
      ...(projectId ? { projectId } : { project: { teamId: auth.teamId } }),
      ...(platform ? { platform } : {}),
      ...(keyword ? { OR: [{ name: { contains: keyword } }, { baseUrl: { contains: keyword } }, { packageName: { contains: keyword } }] } : {}),
    };
    const [rows, total] = await Promise.all([
      prisma.application.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        skip,
        take,
        include: {
          project: { select: { id: true, name: true, key: true } },
          _count: { select: { testCases: true, tasks: true } },
        },
      }),
      prisma.application.count({ where }),
    ]);
    const data = rows.map((app) => {
      const config = parseConfig(app.configJson);
      return {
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
        allowLocal: Boolean(config.allowLocal),
        openapi: config.openapi ?? null,
        project: app.project,
        counts: app._count,
        createdAt: app.createdAt.toISOString(),
        updatedAt: app.updatedAt.toISOString(),
      };
    });
    return list(data, total, page, pageSize);
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const auth = await requireAuth(request, { permission: 'asset.write' });
    const body = appInputSchema.parse(await request.json());
    const project = await getProjectForTeam(body.projectId, auth.teamId);
    await assertQuota(auth.teamId, 'apps');

    const baseUrl = body.baseUrl?.trim() || null;
    const allowLocal = Boolean(body.allowLocal);
    if (baseUrl) {
      validateTargetUrl(baseUrl, { allowLocal });
    } else if (body.platform === 'WEB') {
      throw badRequest('Web 应用需要填写目标 URL');
    }

    const openapi = await resolveOpenApiConfig({
      openapiUrl: body.openapiUrl,
      openapiContent: body.openapiContent,
      allowLocal,
    });
    const config = {
      ...(body.config ?? {}),
      ...(allowLocal ? { allowLocal: true } : {}),
      ...(openapi ? { openapi } : {}),
    };
    if (!allowLocal) delete (config as Record<string, unknown>).allowLocal;

    const app = await prisma.application.create({
      data: {
        projectId: project.id,
        name: body.name,
        platform: body.platform,
        baseUrl,
        packageUrl: body.packageUrl?.trim() || null,
        packageName: body.packageName?.trim() || null,
        packageSize: body.packageSize ?? null,
        repository: body.repository?.trim() || null,
        requirementText: body.requirementText?.trim() || null,
        status: 'READY',
        configJson: JSON.stringify(config),
      },
    });
    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: 'application.created',
      target: `application:${app.id}`,
      metadata: { name: app.name, platform: app.platform, projectId: project.id, openapi: Boolean(openapi) },
    });
    return ok(
      {
        id: app.id,
        name: app.name,
        platform: app.platform,
        baseUrl: app.baseUrl,
        allowLocal,
        openapi: openapi ?? null,
        createdAt: app.createdAt.toISOString(),
      },
      201,
    );
  });
}
