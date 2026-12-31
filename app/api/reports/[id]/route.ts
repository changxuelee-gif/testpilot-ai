import { handle, ok, notFound } from '@/lib/api/http';
import { requireAuth } from '@/lib/auth/context';
import { getReportForTeam, shareUrlForToken } from '@/lib/reports';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const auth = await requireAuth(request);
    const detail = await getReportForTeam(params.id, auth.teamId);
    if (!detail) throw notFound('报告不存在或不属于当前团队');
    return ok({
      ...detail,
      shareUrl: shareUrlForToken(detail.shareToken),
    });
  });
}
