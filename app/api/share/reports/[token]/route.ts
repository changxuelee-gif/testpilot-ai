import { handle, ok, notFound, tooMany } from '@/lib/api/http';
import { getReportByShareToken, reportExportPayload } from '@/lib/reports';
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: { token: string } }) {
  return handle(async () => {
    const rate = await checkRateLimit(`share:${getClientIp(request)}`, 120, 60 * 1000);
    if (!rate.allowed) throw tooMany('访问过于频繁，请稍后重试');
    const detail = await getReportByShareToken(params.token);
    if (!detail) throw notFound('分享链接无效或报告不存在');
    return ok(reportExportPayload(detail));
  });
}
