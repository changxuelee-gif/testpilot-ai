import nodemailer from 'nodemailer';
import { prisma } from '@/lib/db/prisma';
import { getCategorySettings } from '@/lib/settings';
import { getEnv } from '@/lib/config';
import { logger } from '@/lib/logger';
import { renderEmailTemplate, type EmailTemplateName } from '@/lib/email/templates';

export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text?: string;
  template?: string;
  meta?: Record<string, unknown>;
}

export interface SendEmailResult {
  ok: boolean;
  provider: string;
  status: 'SENT' | 'LOGGED' | 'FAILED' | 'SKIPPED';
  error?: string;
}

export async function isRealEmailConfigured(): Promise<boolean> {
  const email = await getCategorySettings('email');
  if (!email.enabled) return false;
  if (email.provider === 'smtp') return Boolean(email.smtpHost && email.fromEmail);
  if (email.provider === 'resend') return Boolean(email.resendApiKey && email.fromEmail);
  return false;
}

async function writeEmailLog(input: {
  toEmail: string;
  subject: string;
  template: string;
  provider: string;
  status: string;
  error?: string;
  meta?: Record<string, unknown>;
}) {
  try {
    await prisma.emailLog.create({
      data: {
        toEmail: input.toEmail.slice(0, 191),
        subject: input.subject.slice(0, 255),
        template: (input.template || '').slice(0, 60),
        provider: input.provider.slice(0, 30),
        status: input.status,
        error: input.error ? input.error.slice(0, 4000) : null,
        metaJson: JSON.stringify(input.meta || {}).slice(0, 4000),
      },
    });
  } catch (error) {
    logger.error('email log write failed', { error: String(error) });
  }
}

/**
 * 统一发信入口：根据后台邮件设置选择 Resend / SMTP / 日志回退，所有发信均记录 EmailLog，发信失败不抛出异常。
 */
export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const settings = await getCategorySettings('email');
  const fromName = settings.fromName || 'TestPilot AI';
  const fromEmail = settings.fromEmail || settings.smtpUser || '';
  const from = fromEmail ? `${fromName} <${fromEmail}>` : fromName;
  const template = input.template || '';

  if (!settings.enabled) {
    await writeEmailLog({
      toEmail: input.to,
      subject: input.subject,
      template,
      provider: settings.provider || 'log',
      status: 'SKIPPED',
      meta: { ...input.meta, reason: '邮件服务未启用，已跳过发送' },
    });
    return { ok: false, provider: settings.provider || 'log', status: 'SKIPPED', error: '邮件服务未启用' };
  }

  if (settings.provider === 'log') {
    logger.info('email logged (dev mode)', { to: input.to, subject: input.subject, template });
    await writeEmailLog({
      toEmail: input.to,
      subject: input.subject,
      template,
      provider: 'log',
      status: 'LOGGED',
      meta: { ...input.meta, note: '日志模式：未配置真实 SMTP/Resend，邮件内容仅记录于服务日志' },
    });
    return { ok: true, provider: 'log', status: 'LOGGED' };
  }

  try {
    if (settings.provider === 'smtp') {
      if (!settings.smtpHost || !fromEmail) throw new Error('SMTP 主机或发件邮箱未配置');
      const transport = nodemailer.createTransport({
        host: settings.smtpHost,
        port: settings.smtpPort,
        secure: settings.smtpSecure,
        auth: settings.smtpUser ? { user: settings.smtpUser, pass: settings.smtpPass } : undefined,
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 15_000,
      });
      await transport.sendMail({
        from,
        to: input.to,
        subject: input.subject,
        html: input.html,
        text: input.text,
        replyTo: settings.replyTo || undefined,
      });
    } else if (settings.provider === 'resend') {
      if (!settings.resendApiKey || !fromEmail) throw new Error('Resend API Key 或发件邮箱未配置');
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${settings.resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [input.to],
          subject: input.subject,
          html: input.html,
          text: input.text,
          reply_to: settings.replyTo || undefined,
        }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) {
        const detail = await response.text().catch(() => '');
        throw new Error(`Resend 返回 HTTP ${response.status}: ${detail.slice(0, 200)}`);
      }
    } else {
      throw new Error(`不支持的邮件服务商: ${settings.provider}`);
    }
    await writeEmailLog({
      toEmail: input.to,
      subject: input.subject,
      template,
      provider: settings.provider,
      status: 'SENT',
      meta: input.meta,
    });
    return { ok: true, provider: settings.provider, status: 'SENT' };
  } catch (error) {
    const message = error instanceof Error ? error.message : '未知错误';
    logger.error('email send failed', { to: input.to, subject: input.subject, error: message });
    await writeEmailLog({
      toEmail: input.to,
      subject: input.subject,
      template,
      provider: settings.provider,
      status: 'FAILED',
      error: message,
      meta: input.meta,
    });
    return { ok: false, provider: settings.provider, status: 'FAILED', error: message };
  }
}

export async function sendTemplateEmail(
  template: EmailTemplateName,
  to: string,
  data: Record<string, string | number | undefined>,
  meta?: Record<string, unknown>,
) {
  let siteName = 'TestPilot AI';
  try {
    const general = await getCategorySettings('general');
    siteName = general.siteName || siteName;
  } catch {
    // ignore
  }
  const content = renderEmailTemplate(template, data, siteName);
  return sendEmail({
    to,
    subject: content.subject,
    html: content.html,
    text: content.text,
    template,
    meta: { ...meta, ...(data.url ? { action: 'link' } : {}) },
  });
}

export function appUrl(pathname: string): string {
  return `${getEnv().APP_URL.replace(/\/$/, '')}${pathname.startsWith('/') ? pathname : `/${pathname}`}`;
}

export function safeEmailPreviewBody(text: string | undefined) {
  return (text || '').replace(/\s+/g, ' ').slice(0, 200);
}
