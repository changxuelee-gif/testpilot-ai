import { prisma } from '@/lib/db/prisma';
import { handle, list, ok, conflict, getPagination } from '@/lib/api/http';
import { requireAuth, getProjectForTeam } from '@/lib/auth/context';
import { writeAudit } from '@/lib/audit';
import { encryptJson, decryptJson } from '@/lib/security/crypto';
import { maskIntegrationConfig, type IntegrationConfig } from '@/lib/integrations/notify';
import { integrationCreateSchema, sanitizeIntegrationConfig } from '@/lib/integrations/config';
import { INTEGRATION_LABELS } from '@/lib/constants';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function mapIntegration(integration: {
  id: string;
  projectId: string;
  type: string;
  name: string;
  configEncryptedJson: string;
  enabled: boolean;
  lastStatus: string | null;
  lastMessage: string | null;
  lastUsedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  const config = decryptJson<IntegrationConfig>(integration.configEncryptedJson);
  const masked = maskIntegrationConfig(config);
  return {
    id: integration.id,
    projectId: integration.projectId,
    type: integration.type,
    typeLabel: INTEGRATION_LABELS[integration.type] || integration.type,
    name: integration.name || INTEGRATION_LABELS[integration.type] || integration.type,
    enabled: integration.enabled,
    config: masked,
    hasSecret: Boolean(config.secret) || Boolean(config.apiToken),
    lastStatus: integration.lastStatus,
    lastMessage: integration.lastMessage,
    lastUsedAt: integration.lastUsedAt?.toISOString() ?? null,
    createdAt: integration.createdAt.toISOString(),
    updatedAt: integration.updatedAt.toISOString(),
  };
}

export async function GET(request: Request) {
  return handle(async () => {
    const auth = await requireAuth(request);
    const { page, pageSize, skip, take, url } = getPagination(request, { page: 1, pageSize: 50 });
    const projectId = url.searchParams.get('projectId');
    if (projectId) await getProjectForTeam(projectId, auth.teamId);
    const where = {
      project: { teamId: auth.teamId },
      ...(projectId ? { projectId } : {}),
    };
    const [rows, total] = await Promise.all([
      prisma.integration.findMany({ where, orderBy: { createdAt: 'asc' }, skip, take }),
      prisma.integration.count({ where }),
    ]);
    return list(rows.map(mapIntegration), total, page, pageSize);
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const auth = await requireAuth(request, { permission: 'integration.write' });
    const body = integrationCreateSchema.parse(await request.json());
    const project = await getProjectForTeam(body.projectId, auth.teamId);
    const config = sanitizeIntegrationConfig(body.type, body.config);
    const existing = await prisma.integration.findFirst({
      where: { projectId: project.id, type: body.type },
      select: { id: true },
    });
    if (existing) throw conflict('该项目已存在同类型集成，请直接编辑已有配置');
    const integration = await prisma.integration.create({
      data: {
        projectId: project.id,
        type: body.type,
        name: body.name || INTEGRATION_LABELS[body.type] || body.type,
        configEncryptedJson: encryptJson(config, 'integrations'),
        enabled: body.enabled,
      },
    });
    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: 'integration.created',
      target: `integration:${integration.id}`,
      metadata: { projectId: project.id, type: body.type, name: integration.name },
    });
    return ok(mapIntegration(integration), 201);
  });
}
