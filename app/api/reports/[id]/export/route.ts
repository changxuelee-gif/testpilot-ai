import { handle, notFound, badRequest } from '@/lib/api/http';
import { requireAuth } from '@/lib/auth/context';
import { getReportForTeam, reportExportPayload } from '@/lib/reports';
import { renderReportHtml } from '@/lib/report-html';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const auth = await requireAuth(request);
    const detail = await getReportForTeam(params.id, auth.teamId);
    if (!detail) throw notFound('报告不存在或不属于当前团队');

    const format = new URL(request.url).searchParams.get('format') || 'json';
    if (format !== 'json' && format !== 'html') throw badRequest('format 仅支持 json 或 html');

    if (format === 'html') {
      const html = renderReportHtml(detail);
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
