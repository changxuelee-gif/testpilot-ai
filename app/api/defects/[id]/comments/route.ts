import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, ok, notFound } from '@/lib/api/http';
import { requireAuth } from '@/lib/auth/context';
import { writeAudit } from '@/lib/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const schema = z.object({ body: z.string().trim().min(1, '评论内容不能为空').max(2000, '评论最多 2000 字') });

export async function POST(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const auth = await requireAuth(request, { permission: 'comment.write' });
    const defect = await prisma.defect.findFirst({
      where: { id: params.id, project: { teamId: auth.teamId } },
      select: { id: true, projectId: true, title: true },
    });
    if (!defect) throw notFound('缺陷不存在或不属于当前团队');
    const body = schema.parse(await request.json());

    const comment = await prisma.comment.create({
      data: { defectId: defect.id, authorId: auth.user.id, body: body.body },
      include: { author: { select: { id: true, name: true, email: true } } },
    });
    await prisma.defect.update({ where: { id: defect.id }, data: { updatedAt: new Date() } });
    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: 'defect.commented',
      target: `defect:${defect.id}`,
      metadata: { commentId: comment.id, length: body.body.length },
    });
    return ok(
      {
        id: comment.id,
        body: comment.body,
        author: comment.author,
        createdAt: comment.createdAt.toISOString(),
      },
      201,
    );
  });
}
