import { prisma } from '@/lib/db/prisma';
import { handle, list, getPagination, parseJson } from '@/lib/api/http';
import { requireAuth } from '@/lib/auth/context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return handle(async () => {
    const auth = await requireAuth(request, { permission: 'audit.read' });
    const { page, pageSize, skip, take, url } = getPagination(request, { page: 1, pageSize: 30 });
    const action = url.searchParams.get('action');
    const actorId = url.searchParams.get('actorId');
    const keyword = url.searchParams.get('q')?.trim();
    const where = {
      teamId: auth.teamId,
      ...(action ? { action: { startsWith: action } } : {}),
      ...(actorId ? { actorId } : {}),
      ...(keyword
        ? {
            OR: [
              { action: { contains: keyword } },
              { target: { contains: keyword } },
              { metadataJson: { contains: keyword } },
            ],
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: { actor: { select: { id: true, name: true, email: true } } },
      }),
      prisma.auditLog.count({ where }),
    ]);
    const data = rows.map((log) => ({
      id: log.id,
      action: log.action,
      target: log.target,
      actor: log.actor,
      actorId: log.actorId,
      metadata: parseJson<Record<string, unknown>>(log.metadataJson, {}),
      createdAt: log.createdAt.toISOString(),
    }));
    return list(data, total, page, pageSize);
  });
}
