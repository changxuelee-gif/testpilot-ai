import { handle, notFound, badRequest, tooMany } from '@/lib/api/http';
import { getReportByShareToken, reportExportPayload } from '@/lib/reports';
import { renderReportHtml } from '@/lib/report-html';
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: { token: string } }) {
  return handle(async () => {
    const rate = await checkRateLimit(`share-export:${getClientIp(request)}`, 60, 60 * 1000);
    if (!rate.allowed) throw tooMany('访问过于频繁，请稍后重试');
    const detail = await getReportByShareToken(params.token);
    if (!detail) throw notFound('分享链接无效或报告不存在');

    const format = new URL(request.url).searchParams.get('format') || 'json';
    if (format !== 'json' && format !== 'html') throw badRequest('format 仅支持 json 或 html');

    if (format === 'html') {
      const html = renderReportHtml(detail, { publicView: true });
      return new Response(html, {
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Disposition': `attachment; filename="testpilot-report-${detail.id.slice(0, 8)}.html"`,
          'Cache-Control': 'no-store',
        },
      });
    }
    const payload = reportExportPayload(detail);
    return new Response(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="testpilot-report-${detail.id.slice(0, 8)}.json"`,
        'Cache-Control': 'no-store',
      },
    });
  });
}
