import { prisma } from '@/lib/db/prisma';
import { handle, list, getPagination } from '@/lib/api/http';
import { requirePlatformAdmin } from '@/lib/platform-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return handle(async () => {
    await requirePlatformAdmin(request);
    const { page, pageSize, skip, take, url } = getPagination(request, { page: 1, pageSize: 30 });
    const q = url.searchParams.get('q')?.trim();
    const where = q
      ? { OR: [{ action: { contains: q } }, { actorEmail: { contains: q } }, { target: { contains: q } }] }
      : {};
    const [rows, total] = await Promise.all([
      prisma.adminAuditLog.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take }),
      prisma.adminAuditLog.count({ where }),
    ]);
    return list(
      rows.map((log) => ({
        id: log.id,
        actorEmail: log.actorEmail,
        action: log.action,
        target: log.target,
        metadata: log.metadataJson ? JSON.parse(log.metadataJson) : {},
        ip: log.ip,
        createdAt: log.createdAt.toISOString(),
      })),
      total,
      page,
      pageSize,
    );
  });
}
