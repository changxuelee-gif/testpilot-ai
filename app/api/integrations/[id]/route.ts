import { prisma } from '@/lib/db/prisma';
import { handle, ok, notFound } from '@/lib/api/http';
import { requireAuth } from '@/lib/auth/context';
import { writeAudit } from '@/lib/audit';
import { encryptJson, decryptJson } from '@/lib/security/crypto';
import { mergeIntegrationConfig, maskIntegrationConfig, type IntegrationConfig } from '@/lib/integrations/notify';
import { integrationUpdateSchema, sanitizeIntegrationConfig } from '@/lib/integrations/config';
import { INTEGRATION_LABELS } from '@/lib/constants';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function loadIntegration(id: string, teamId: string) {
  const integration = await prisma.integration.findFirst({
    where: { id, project: { teamId } },
    include: { project: { select: { id: true, name: true, key: true } } },
  });
  if (!integration) throw notFound('集成不存在或不属于当前团队');
  return integration;
}

function mapDetail(integration: Awaited<ReturnType<typeof loadIntegration>>) {
  const config = decryptJson<IntegrationConfig>(integration.configEncryptedJson);
  return {
    id: integration.id,
    projectId: integration.projectId,
    project: integration.project,
    type: integration.type,
    typeLabel: INTEGRATION_LABELS[integration.type] || integration.type,
    name: integration.name || INTEGRATION_LABELS[integration.type] || integration.type,
    enabled: integration.enabled,
    config: maskIntegrationConfig(config),
    hasSecret: Boolean(config.secret) || Boolean(config.apiToken),
    lastStatus: integration.lastStatus,
    lastMessage: integration.lastMessage,
    lastUsedAt: integration.lastUsedAt?.toISOString() ?? null,
    createdAt: integration.createdAt.toISOString(),
    updatedAt: integration.updatedAt.toISOString(),
  };
}

export async function GET(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const auth = await requireAuth(request);
    const integration = await loadIntegration(params.id, auth.teamId);
    return ok(mapDetail(integration));
  });
}

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const auth = await requireAuth(request, { permission: 'integration.write' });
    const integration = await loadIntegration(params.id, auth.teamId);
    const body = integrationUpdateSchema.parse(await request.json());
    let nextConfig: Record<string, unknown> | null = null;
    if (body.config) {
      const existing = decryptJson<IntegrationConfig>(integration.configEncryptedJson);
      const mergedIncoming = mergeIntegrationConfig(existing, body.config);
      nextConfig = sanitizeIntegrationConfig(integration.type, mergedIncoming, existing);
    }
    const updated = await prisma.integration.update({
      where: { id: integration.id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.enabled !== undefined ? { enabled: body.enabled } : {}),
        ...(nextConfig ? { configEncryptedJson: encryptJson(nextConfig, 'integrations') } : {}),
      },
    });
    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: 'integration.updated',
      target: `integration:${integration.id}`,
      metadata: { projectId: integration.projectId, type: integration.type, enabled: updated.enabled, name: updated.name, configChanged: Boolean(nextConfig) },
    });
    const fresh = await loadIntegration(integration.id, auth.teamId);
    return ok(mapDetail(fresh));
  });
}

export async function DELETE(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const auth = await requireAuth(request, { permission: 'integration.write' });
    const integration = await loadIntegration(params.id, auth.teamId);
    await prisma.integration.delete({ where: { id: integration.id } });
    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: 'integration.deleted',
      target: `integration:${integration.id}`,
      metadata: { projectId: integration.projectId, type: integration.type, name: integration.name },
    });
    return ok({ deleted: true, id: integration.id });
  });
}
