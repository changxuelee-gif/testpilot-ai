import { handle, ok, notFound } from '@/lib/api/http';
import { requireAuth } from '@/lib/auth/context';
import { getTaskDetailForTeam } from '@/lib/task-detail';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const auth = await requireAuth(request);
    const detail = await getTaskDetailForTeam(params.id, auth.teamId);
    if (!detail) throw notFound('测试任务不存在或不属于当前团队');
    return ok(detail);
  });
}
