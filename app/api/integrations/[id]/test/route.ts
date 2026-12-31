import { prisma } from '@/lib/db/prisma';
import { handle, ok, notFound } from '@/lib/api/http';
import { requireAuth } from '@/lib/auth/context';
import { writeAudit } from '@/lib/audit';
import { testIntegration } from '@/lib/integrations/notify';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const auth = await requireAuth(request, { permission: 'integration.write' });
    const integration = await prisma.integration.findFirst({
      where: { id: params.id, project: { teamId: auth.teamId } },
    });
    if (!integration) throw notFound('集成不存在或不属于当前团队');

    const result = await testIntegration(integration);
    await prisma.integration.update({
      where: { id: integration.id },
      data: {
        lastStatus: result.success ? 'SUCCESS' : 'FAILED',
        lastMessage: result.message.slice(0, 300),
        lastUsedAt: new Date(),
      },
    });
    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: 'integration.tested',
      target: `integration:${integration.id}`,
      metadata: { projectId: integration.projectId, type: integration.type, success: result.success, statusCode: result.statusCode, message: result.message },
    });
    return ok({
      result,
      integration: {
        id: integration.id,
        lastStatus: result.success ? 'SUCCESS' : 'FAILED',
        lastMessage: result.message.slice(0, 300),
        lastUsedAt: new Date().toISOString(),
      },
    });
  });
}
