import { prisma } from '@/lib/db/prisma';
import { handle, ok, notFound } from '@/lib/api/http';
import { requireAuth } from '@/lib/auth/context';
import { writeAudit } from '@/lib/audit';
import { syncDefectToExternal } from '@/lib/integrations/defect-sync';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const auth = await requireAuth(request, { permission: 'defect.write' });
    const defect = await prisma.defect.findFirst({
      where: { id: params.id, project: { teamId: auth.teamId } },
      include: { project: { select: { id: true, name: true, key: true } } },
    });
    if (!defect) throw notFound('缺陷不存在或不属于当前团队');

    const sync = await syncDefectToExternal(defect);
    const updated = await prisma.defect.update({
      where: { id: defect.id },
      data: sync.attempted
        ? {
            externalKey: sync.success ? sync.externalKey ?? null : defect.externalKey,
            externalUrl: sync.success ? sync.externalUrl ?? null : defect.externalUrl,
            externalSystem: sync.success ? sync.system ?? null : defect.externalSystem,
            syncError: sync.success ? null : sync.error ?? '外部同步失败',
          }
        : { syncError: sync.error ?? '未找到已启用的外部缺陷同步集成' },
    });

    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: 'defect.synced',
      target: `defect:${defect.id}`,
      metadata: { attempted: sync.attempted, success: sync.success, system: sync.system ?? null, externalKey: sync.externalKey ?? null, error: sync.error ?? null },
    });

    return ok({
      defect: {
        id: updated.id,
        externalKey: updated.externalKey,
        externalUrl: updated.externalUrl,
        externalSystem: updated.externalSystem,
        syncError: updated.syncError,
        updatedAt: updated.updatedAt.toISOString(),
      },
      sync,
    });
  });
}
