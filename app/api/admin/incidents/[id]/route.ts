import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, ok, notFound } from '@/lib/api/http';
import { requirePlatformAdmin, writeAdminAudit } from '@/lib/platform-admin';
import { incidentSchema, serializeIncident } from '@/lib/incidents';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const patchSchema = incidentSchema.partial();

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const ctx = await requirePlatformAdmin(request, { write: true });
    const body = patchSchema.parse(await request.json());
    const incident = await prisma.serviceIncident.findUnique({ where: { id: params.id } });
    if (!incident) throw notFound('事件不存在');
    const now = new Date();
    let resolvedAt = incident.resolvedAt;
    if (body.status !== undefined) {
      resolvedAt = body.status === 'RESOLVED' ? incident.resolvedAt || now : null;
    }
    const updated = await prisma.serviceIncident.update({
      where: { id: incident.id },
      data: {
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.status !== undefined ? { status: body.status } : {}),
        ...(body.impact !== undefined ? { impact: body.impact } : {}),
        ...(body.components !== undefined ? { componentsJson: JSON.stringify(body.components) } : {}),
        ...(body.body !== undefined ? { body: body.body } : {}),
        ...(body.startedAt !== undefined ? { startedAt: new Date(body.startedAt) } : {}),
        ...(body.published !== undefined ? { published: body.published } : {}),
        resolvedAt,
      },
    });
    await writeAdminAudit({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      action: 'incident.updated',
      target: `incident:${incident.id}`,
      metadata: { title: updated.title, status: updated.status, fields: Object.keys(body) },
      ip: ctx.ip,
    });
    return ok(serializeIncident(updated));
  });
}

export async function DELETE(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const ctx = await requirePlatformAdmin(request, { write: true });
    const incident = await prisma.serviceIncident.findUnique({ where: { id: params.id } });
    if (!incident) throw notFound('事件不存在');
    await prisma.serviceIncident.delete({ where: { id: incident.id } });
    await writeAdminAudit({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      action: 'incident.deleted',
      target: `incident:${incident.id}`,
      metadata: { title: incident.title },
      ip: ctx.ip,
    });
    return ok({ id: incident.id, deleted: true });
  });
}
