import { prisma } from '@/lib/db/prisma';
import { handle, list, getPagination } from '@/lib/api/http';
import { requirePlatformAdmin } from '@/lib/platform-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return handle(async () => {
    await requirePlatformAdmin(request);
    const { page, pageSize, skip, take, url } = getPagination(request, { page: 1, pageSize: 30 });
    const status = url.searchParams.get('status');
    const template = url.searchParams.get('template');
    const q = url.searchParams.get('q')?.trim();
    const where = {
      ...(status ? { status } : {}),
      ...(template ? { template } : {}),
      ...(q ? { OR: [{ toEmail: { contains: q } }, { subject: { contains: q } }] } : {}),
    };
    const [rows, total] = await Promise.all([
      prisma.emailLog.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take }),
      prisma.emailLog.count({ where }),
    ]);
    return list(
      rows.map((log) => ({
        id: log.id,
        toEmail: log.toEmail,
        subject: log.subject,
        template: log.template,
        provider: log.provider,
        status: log.status,
        error: log.error,
        createdAt: log.createdAt.toISOString(),
      })),
      total,
      page,
      pageSize,
    );
  });
}
