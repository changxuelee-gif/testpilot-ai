import crypto from 'crypto';
import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, ok, notFound, conflict } from '@/lib/api/http';
import { requirePlatformAdmin, writeAdminAudit } from '@/lib/platform-admin';
import { hashPassword } from '@/lib/auth/password';
import { sendTemplateEmail, appUrl } from '@/lib/email/service';
import { serializeDataRequest, DATA_REQUEST_STATUS_LABELS, DATA_REQUEST_TYPE_LABELS } from '@/lib/privacy/data-request';
import { logger } from '@/lib/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const patchSchema = z.object({
  action: z.enum(['start', 'complete', 'reject']),
  note: z.string().trim().max(1000).optional(),
  result: z.record(z.unknown()).optional(),
});

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const ctx = await requirePlatformAdmin(request, { write: true });
    const body = patchSchema.parse(await request.json());
    const req = await prisma.dataRequest.findUnique({
      where: { id: params.id },
      include: { user: { select: { id: true, email: true, name: true } } },
    });
    if (!req) throw notFound('数据请求不存在');
    const now = new Date();
    const resultPayload: Record<string, unknown> = { ...(body.result || {}) };
    if (body.note) resultPayload.note = body.note;

    if (body.action === 'start') {
      if (req.status !== 'PENDING') throw conflict('仅待处理的请求可开始处理');
      const updated = await prisma.dataRequest.update({
        where: { id: req.id },
        data: { status: 'PROCESSING', handledBy: ctx.user.email },
      });
      sendTemplateEmail(
        'data_request_update',
        req.user.email,
        {
          requestNo: req.requestNo,
          type: DATA_REQUEST_TYPE_LABELS[req.type] || req.type,
          status: DATA_REQUEST_STATUS_LABELS.PROCESSING,
          note: body.note || '管理员已开始处理您的数据请求，处理完成后会再次通知。',
          url: appUrl('/settings/privacy'),
        },
        { dataRequestId: req.id },
      ).catch(() => undefined);
      await writeAdminAudit({
        actorId: ctx.user.id,
        actorEmail: ctx.user.email,
        action: 'data_request.started',
        target: `data-request:${req.id}`,
        metadata: { requestNo: req.requestNo, userId: req.userId, type: req.type },
        ip: ctx.ip,
      });
      return ok({ ...serializeDataRequest(updated), user: { id: req.user.id, name: req.user.name, email: req.user.email } });
    }

    if (req.status === 'COMPLETED' || req.status === 'REJECTED') {
      throw conflict('该数据请求已处理完毕，无法重复操作');
    }

    if (body.action === 'reject') {
      if (!body.note) throw conflict('驳回请求时请填写原因说明');
      resultPayload.note = body.note;
      const updated = await prisma.dataRequest.update({
        where: { id: req.id },
        data: { status: 'REJECTED', handledBy: ctx.user.email, handledAt: now, resultJson: JSON.stringify(resultPayload) },
      });
      sendTemplateEmail(
        'data_request_update',
        req.user.email,
        {
          requestNo: req.requestNo,
          type: DATA_REQUEST_TYPE_LABELS[req.type] || req.type,
          status: DATA_REQUEST_STATUS_LABELS.REJECTED,
          note: body.note,
          url: appUrl('/settings/privacy'),
        },
        { dataRequestId: req.id },
      ).catch(() => undefined);
      await writeAdminAudit({
        actorId: ctx.user.id,
        actorEmail: ctx.user.email,
        action: 'data_request.rejected',
        target: `data-request:${req.id}`,
        metadata: { requestNo: req.requestNo, note: body.note },
        ip: ctx.ip,
      });
      return ok({ ...serializeDataRequest(updated), user: { id: req.user.id, name: req.user.name, email: req.user.email } });
    }

    // complete：先发送完成通知，再执行账号匿名化
    const anonymize = req.type === 'DELETE' || req.type === 'DELETE_ACCOUNT';
    if (anonymize) {
      const stamped = await prisma.$transaction(async (tx) => {
        const updated = await tx.dataRequest.update({
          where: { id: req.id },
          data: { status: 'COMPLETED', handledBy: ctx.user.email, handledAt: now, resultJson: JSON.stringify({ ...resultPayload, anonymized: true }) },
        });
        const randomPassword = crypto.randomBytes(24).toString('hex');
        const passwordHash = await hashPassword(`${randomPassword}Aa1`);
        await tx.authToken.updateMany({ where: { userId: req.userId, usedAt: null }, data: { usedAt: now } });
        await tx.consentRecord.updateMany({ where: { userId: req.userId }, data: { userId: null } });
        await tx.user.update({
          where: { id: req.userId },
          data: {
            email: `deleted-${req.userId}@deleted.local`,
            name: '已注销用户',
            passwordHash,
            avatarUrl: null,
            emailVerifiedAt: null,
            isActive: false,
            notifyEmail: false,
          },
        });
        return updated;
      });
      sendTemplateEmail(
        'data_request_update',
        req.user.email,
        {
          requestNo: req.requestNo,
          type: DATA_REQUEST_TYPE_LABELS[req.type] || req.type,
          status: DATA_REQUEST_STATUS_LABELS.COMPLETED,
          note: body.note || '您的账号注销与数据删除请求已完成，账号已停用并完成匿名化处理。',
          url: appUrl('/legal/privacy'),
        },
        { dataRequestId: req.id },
      ).catch(() => undefined);
      await writeAdminAudit({
        actorId: ctx.user.id,
        actorEmail: ctx.user.email,
        action: 'data_request.completed_anonymized',
        target: `data-request:${req.id}`,
        metadata: { requestNo: req.requestNo, userId: req.userId, type: req.type },
        ip: ctx.ip,
      });
      logger.info('data request completed with anonymization', { requestNo: req.requestNo, userId: req.userId });
      return ok({ ...serializeDataRequest(stamped), user: { id: req.user.id, name: '已注销用户', email: req.user.email } });
    }

    const updated = await prisma.dataRequest.update({
      where: { id: req.id },
      data: { status: 'COMPLETED', handledBy: ctx.user.email, handledAt: now, resultJson: JSON.stringify(resultPayload) },
    });
    sendTemplateEmail(
      'data_request_update',
      req.user.email,
      {
        requestNo: req.requestNo,
        type: DATA_REQUEST_TYPE_LABELS[req.type] || req.type,
        status: DATA_REQUEST_STATUS_LABELS.COMPLETED,
        note: body.note || '您的数据请求已处理完成。',
        url: appUrl('/settings/privacy'),
      },
      { dataRequestId: req.id },
    ).catch(() => undefined);
    await writeAdminAudit({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      action: 'data_request.completed',
      target: `data-request:${req.id}`,
      metadata: { requestNo: req.requestNo, type: req.type, note: body.note || null },
      ip: ctx.ip,
    });
    return ok({ ...serializeDataRequest(updated), user: { id: req.user.id, name: req.user.name, email: req.user.email } });
  });
}
