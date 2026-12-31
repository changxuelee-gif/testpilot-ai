import { z } from 'zod';
import { handle, ok } from '@/lib/api/http';
import { requirePlatformAdmin, writeAdminAudit } from '@/lib/platform-admin';
import { sendEmail, appUrl } from '@/lib/email/service';
import { getPublicSiteConfig } from '@/lib/settings';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const schema = z.object({
  to: z.string().trim().email('请输入有效的收件邮箱').optional(),
});

export async function POST(request: Request) {
  return handle(async () => {
    const ctx = await requirePlatformAdmin(request, { write: true });
    const body = schema.parse(await request.json());
    const site = await getPublicSiteConfig();
    const to = body.to || ctx.user.email;
    const result = await sendEmail({
      to,
      subject: `【${site.siteName}】邮件通道测试`,
      html: `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;line-height:1.7;color:#111827">
<p>这是一封来自 ${site.siteName} 管理后台的测试邮件。</p>
<p>触发管理员：${ctx.user.email}</p>
<p>发送时间：${new Date().toISOString()}</p>
<p>若您收到此邮件，说明当前邮件服务配置可正常投递。</p>
<p><a href="${appUrl('/admin/settings')}">前往管理后台</a></p>
</div>`,
      text: `这是一封来自 ${site.siteName} 管理后台的测试邮件，触发管理员：${ctx.user.email}。`,
      template: 'test_email',
      meta: { triggeredBy: ctx.user.email },
    });
    await writeAdminAudit({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      action: 'email.tested',
      target: `email:${to}`,
      metadata: { result: result.status, provider: result.provider, error: result.error || null },
      ip: ctx.ip,
    });
    return ok(result);
  });
}
