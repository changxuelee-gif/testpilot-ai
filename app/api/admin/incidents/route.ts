import { prisma } from '@/lib/db/prisma';
import { handle, ok } from '@/lib/api/http';
import { requirePlatformAdmin, writeAdminAudit } from '@/lib/platform-admin';
import { incidentSchema, serializeIncident } from '@/lib/incidents';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return handle(async () => {
    await requirePlatformAdmin(request);
    const incidents = await prisma.serviceIncident.findMany({ orderBy: { startedAt: 'desc' } });
    return ok(incidents.map(serializeIncident));
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const ctx = await requirePlatformAdmin(request, { write: true });
    const body = incidentSchema.parse(await request.json());
    const now = new Date();
    const incident = await prisma.serviceIncident.create({
      data: {
        title: body.title,
        status: body.status,
        impact: body.impact,
        componentsJson: JSON.stringify(body.components),
        body: body.body,
        startedAt: body.startedAt ? new Date(body.startedAt) : now,
        resolvedAt: body.status === 'RESOLVED' ? now : null,
        published: body.published,
        createdBy: ctx.user.email,
      },
    });
    await writeAdminAudit({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      action: 'incident.created',
      target: `incident:${incident.id}`,
      metadata: { title: incident.title, status: incident.status, impact: incident.impact },
      ip: ctx.ip,
    });
    return ok(serializeIncident(incident), 201);
  });
}
