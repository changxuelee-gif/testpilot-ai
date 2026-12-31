import { prisma } from '@/lib/db/prisma';
import { handle, list, getPagination } from '@/lib/api/http';
import { requireAuth } from '@/lib/auth/context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return handle(async () => {
    const auth = await requireAuth(request);
    const { page, pageSize, skip, take, url } = getPagination(request, { page: 1, pageSize: 50 });
    const platform = url.searchParams.get('platform');
    const status = url.searchParams.get('status');
    const where = {
      teamId: auth.teamId,
      ...(platform ? { platform } : {}),
      ...(status ? { status } : {}),
    };
    const [rows, total] = await Promise.all([
      prisma.device.findMany({ where, orderBy: [{ status: 'asc' }, { name: 'asc' }], skip, take }),
      prisma.device.count({ where }),
    ]);
    const data = rows.map((device) => ({
      id: device.id,
      name: device.name,
      platform: device.platform,
      kind: device.kind,
      status: device.status,
      location: device.location,
      osVersion: device.osVersion,
      currentTaskName: device.currentTaskName,
      capabilities: (() => {
        try {
          const parsed = JSON.parse(device.capabilitiesJson) as unknown;
          return Array.isArray(parsed) ? parsed.map(String) : [];
        } catch {
          return [];
        }
      })(),
      createdAt: device.createdAt.toISOString(),
    }));
    return list(data, total, page, pageSize);
  });
}
