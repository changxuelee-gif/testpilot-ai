import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, ok, ApiError, tooMany } from '@/lib/api/http';
import { requireAuth } from '@/lib/auth/context';
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit';
import { generateDataRequestNo } from '@/lib/billing/service';
import { writeAudit } from '@/lib/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const createSchema = z.object({
  type: z.enum(['DELETE', 'CORRECT', 'DELETE_ACCOUNT']).default('DELETE_ACCOUNT'),
  note: z.string().max(1000).optional().default(''),
});

export async function GET(request: Request) {
  return handle(async () => {
    const auth = await requireAuth(request);
    const requests = await prisma.dataRequest.findMany({
      where: { userId: auth.user.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return ok(
      requests.map((r) => ({
        id: r.id,
        requestNo: r.requestNo,
        type: r.type,
        status: r.status,
        note: r.note,
        handledAt: r.handledAt?.toISOString() || null,
        createdAt: r.createdAt.toISOString(),
      })),
    );
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const auth = await requireAuth(request);
    const ip = getClientIp(request);
    const rate = await checkRateLimit(`privacy-request:${auth.user.id}`, 5, 60 * 60 * 1000);
    if (!rate.allowed) throw tooMany('提交过于频繁，请稍后再试');
    const body = createSchema.parse(await request.json());

    const existing = await prisma.dataRequest.findFirst({
      where: { userId: auth.user.id, status: { in: ['PENDING', 'PROCESSING'] } },
    });
    if (existing) throw new ApiError(409, 'REQUEST_EXISTS', `您已有处理中的数据请求 ${existing.requestNo}，请等待处理完成`);

    const created = await prisma.dataRequest.create({
      data: {
        requestNo: generateDataRequestNo(),
        teamId: auth.teamId,
        userId: auth.user.id,
        type: body.type === 'CORRECT' ? 'CORRECT' : body.type === 'DELETE' ? 'DELETE' : 'DELETE_ACCOUNT',
        status: 'PENDING',
        note: body.note || null,
      },
    });
    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: 'privacy.data_request_created',
      target: `data_request:${created.id}`,
      metadata: { type: created.type, requestNo: created.requestNo, ip },
    });
    return ok(
      {
        id: created.id,
        requestNo: created.requestNo,
        type: created.type,
        status: created.status,
        createdAt: created.createdAt.toISOString(),
      },
      201,
    );
  });
}
