export type EmailTemplateName =
  | 'verify_email'
  | 'password_reset'
  | 'team_invite'
  | 'task_completed'
  | 'defect_assigned'
  | 'ticket_created'
  | 'ticket_reply'
  | 'order_paid'
  | 'invoice_issued'
  | 'data_request_update';

export interface EmailContent {
  subject: string;
  html: string;
  text: string;
}

interface LayoutOptions {
  siteName: string;
  title: string;
  intro: string;
  bodyLines?: string[];
  ctaLabel?: string;
  ctaUrl?: string;
  footer?: string;
}

function layout(opts: LayoutOptions): string {
  const lines = (opts.bodyLines || []).map((line) => `<p style="margin:0 0 12px;color:#334155;font-size:14px;line-height:1.7">${line}</p>`).join('');
  const cta = opts.ctaUrl
    ? `<p style="margin:24px 0"><a href="${opts.ctaUrl}" style="display:inline-block;padding:10px 20px;border-radius:8px;background:#2563EB;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600">${opts.ctaLabel || '查看详情'}</a></p><p style="margin:0 0 12px;color:#64748B;font-size:12px;word-break:break-all">若按钮无法点击，请复制链接到浏览器打开：${opts.ctaUrl}</p>`
    : '';
  return `<!doctype html><html lang="zh-CN"><body style="margin:0;padding:24px;background:#F1F5F9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #E2E8F0">
<tr><td style="background:#0B1220;padding:20px 28px;color:#EAF1FF;font-size:16px;font-weight:600">${opts.siteName}</td></tr>
<tr><td style="padding:28px">
<h1 style="margin:0 0 16px;font-size:20px;color:#0F172A">${opts.title}</h1>
<p style="margin:0 0 16px;color:#334155;font-size:14px;line-height:1.7">${opts.intro}</p>
${lines}${cta}
</td></tr>
<tr><td style="padding:16px 28px;background:#F8FAFC;color:#64748B;font-size:12px;line-height:1.6">${opts.footer || '此为系统自动发送邮件，请勿直接回复。'}</td></tr>
</table></td></tr></table></body></html>`;
}

function toText(title: string, lines: string[], ctaUrl?: string): string {
  return [title, '', ...lines, ctaUrl ? `\n链接：${ctaUrl}` : ''].join('\n').trim();
}

export function renderEmailTemplate(
  template: EmailTemplateName,
  data: Record<string, string | number | undefined>,
  siteName = 'TestPilot AI',
): EmailContent {
  const d = data;
  const s = (key: string, fallback = '') => String(d[key] ?? fallback);
  switch (template) {
    case 'verify_email': {
      const lines = [`欢迎注册 ${siteName}，请点击下方按钮验证您的邮箱：${s('email')}`, '验证链接 24 小时内有效。'];
      return {
        subject: `【${siteName}】请验证您的邮箱`,
        html: layout({
          siteName,
          title: '验证您的邮箱',
          intro: `欢迎注册 ${siteName}，请验证邮箱 ${s('email')} 以完成账号激活。`,
          bodyLines: ['验证链接 24 小时内有效。如非本人操作，请忽略本邮件。'],
          ctaLabel: '验证邮箱',
          ctaUrl: s('url'),
        }),
        text: toText('验证您的邮箱', lines, s('url')),
      };
    }
    case 'password_reset': {
      const lines = [`我们收到了重置 ${s('email')} 登录密码的请求。`, '重置链接 30 分钟内有效，仅可使用一次。', '如非本人操作，请忽略本邮件，您的密码不会改变。'];
      return {
        subject: `【${siteName}】重置密码`,
        html: layout({
          siteName,
          title: '重置登录密码',
          intro: `我们收到了重置 ${s('email')} 登录密码的请求。`,
          bodyLines: ['重置链接 30 分钟内有效，仅可使用一次。', '如非本人操作，请忽略本邮件，您的密码不会改变。'],
          ctaLabel: '重置密码',
          ctaUrl: s('url'),
        }),
        text: toText('重置登录密码', lines, s('url')),
      };
    }
    case 'team_invite': {
      const lines = [`${s('inviter')} 邀请您加入团队「${s('teamName')}」，角色：${s('role')}。`, `使用邮箱 ${s('email')} 登录或注册后即可加入团队。`];
      return {
        subject: `【${siteName}】${s('inviter')} 邀请您加入团队 ${s('teamName')}`,
        html: layout({
          siteName,
          title: '团队邀请',
          intro: `${s('inviter')} 邀请您加入团队「${s('teamName')}」，角色为 ${s('role')}。`,
          bodyLines: [`请使用邮箱 ${s('email')} 登录 ${siteName} 查看团队数据。`],
          ctaLabel: '进入控制台',
          ctaUrl: s('url'),
        }),
        text: toText('团队邀请', lines, s('url')),
      };
    }
    case 'task_completed': {
      const lines = [`测试任务「${s('taskName')}」已完成。`, `状态：${s('status')}，质量评分：${s('score')}，通过率：${s('passRate')}。`];
      return {
        subject: `【${siteName}】任务完成：${s('taskName')}`,
        html: layout({
          siteName,
          title: '测试任务已完成',
          intro: `测试任务「${s('taskName')}」已执行完成。`,
          bodyLines: [`状态：${s('status')}`, `质量评分：${s('score')}`, `通过率：${s('passRate')}`],
          ctaLabel: '查看报告',
          ctaUrl: s('url'),
        }),
        text: toText('测试任务已完成', lines, s('url')),
      };
    }
    case 'defect_assigned': {
      const lines = [`缺陷「${s('title')}」已指派给您。`, `严重级别：${s('severity')}，所属项目：${s('projectName')}。`];
      return {
        subject: `【${siteName}】新缺陷指派：${s('title')}`,
        html: layout({
          siteName,
          title: '您有新的缺陷待处理',
          intro: `缺陷「${s('title')}」已指派给您。`,
          bodyLines: [`严重级别：${s('severity')}`, `所属项目：${s('projectName')}`],
          ctaLabel: '查看缺陷',
          ctaUrl: s('url'),
        }),
        text: toText('新缺陷指派', lines, s('url')),
      };
    }
    case 'ticket_created': {
      const lines = [`工单 ${s('ticketNo')} 已创建：${s('subject')}`, `优先级：${s('priority')}，我们将在 SLA 时限内响应。`];
      return {
        subject: `【${siteName}】工单已受理 ${s('ticketNo')}`,
        html: layout({
          siteName,
          title: '客服工单已受理',
          intro: `您的工单 ${s('ticketNo')} 已创建，我们会尽快处理。`,
          bodyLines: [`主题：${s('subject')}`, `优先级：${s('priority')}`, `首次响应时限：${s('responseDue')}`, `预计解决时限：${s('resolveDue')}`],
          ctaLabel: '查看工单',
          ctaUrl: s('url'),
        }),
        text: toText('客服工单已受理', lines, s('url')),
      };
    }
    case 'ticket_reply': {
      const lines = [`工单 ${s('ticketNo')}（${s('subject')}）有新的回复。`, s('preview')];
      return {
        subject: `【${siteName}】工单回复 ${s('ticketNo')}`,
        html: layout({
          siteName,
          title: '工单有新回复',
          intro: `工单 ${s('ticketNo')}「${s('subject')}」有新的回复。`,
          bodyLines: [s('preview')],
          ctaLabel: '查看并回复',
          ctaUrl: s('url'),
        }),
        text: toText('工单有新回复', lines, s('url')),
      };
    }
    case 'order_paid': {
      const lines = [`订单 ${s('orderNo')} 已确认收款，金额 ${s('amount')} ${s('currency')}。`, `套餐 ${s('planName')}（${s('billingCycle')}）已生效，有效期至 ${s('periodEnd')}。`];
      return {
        subject: `【${siteName}】订单已支付 ${s('orderNo')}`,
        html: layout({
          siteName,
          title: '订阅已生效',
          intro: `订单 ${s('orderNo')} 已确认收款，感谢您的订阅。`,
          bodyLines: [`金额：${s('amount')} ${s('currency')}`, `套餐：${s('planName')}（${s('billingCycle')}）`, `有效期至：${s('periodEnd')}`],
          ctaLabel: '查看订阅',
          ctaUrl: s('url'),
        }),
        text: toText('订阅已生效', lines, s('url')),
      };
    }
    case 'invoice_issued': {
      const lines = [`订单 ${s('orderNo')} 的发票已开具。`, `发票号：${s('invoiceNo')}，抬头：${s('title')}，金额：${s('amount')} ${s('currency')}。`];
      return {
        subject: `【${siteName}】发票已开具 ${s('invoiceNo')}`,
        html: layout({
          siteName,
          title: '发票已开具',
          intro: `订单 ${s('orderNo')} 的发票已开具，详情如下：`,
          bodyLines: [`发票号：${s('invoiceNo')}`, `抬头：${s('title')}`, `金额：${s('amount')} ${s('currency')}`],
          ctaLabel: '查看订单',
          ctaUrl: s('url'),
        }),
        text: toText('发票已开具', lines, s('url')),
      };
    }
    case 'data_request_update': {
      const lines = [`您的数据请求 ${s('requestNo')}（${s('type')}）状态已更新为：${s('status')}。`, s('note')];
      return {
        subject: `【${siteName}】数据请求进度 ${s('requestNo')}`,
        html: layout({
          siteName,
          title: '数据请求处理进度',
          intro: `您的数据请求 ${s('requestNo')} 状态已更新为 ${s('status')}。`,
          bodyLines: [s('note')],
          ctaLabel: '查看隐私与数据',
          ctaUrl: s('url'),
        }),
        text: toText('数据请求处理进度', lines, s('url')),
      };
    }
    default:
      return { subject: `【${siteName}】通知`, html: layout({ siteName, title: '站内通知', intro: '您有一条新的通知。' }), text: '站内通知' };
  }
}
