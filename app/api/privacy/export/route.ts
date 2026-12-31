import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { handle, unauthorized } from '@/lib/api/http';
import { getAuthContext } from '@/lib/auth/context';
import { writeAudit } from '@/lib/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return handle(async () => {
    const auth = await getAuthContext(request);
    if (!auth) throw unauthorized();

    const [user, memberships, consents, dataRequests, tickets, tasks, comments, defects, membershipsTeams] = await Promise.all([
      prisma.user.findUnique({
        where: { id: auth.user.id },
        select: { id: true, email: true, name: true, avatarUrl: true, notifyEmail: true, emailVerifiedAt: true, createdAt: true, updatedAt: true, lastLoginAt: true },
      }),
      prisma.membership.findMany({
        where: { userId: auth.user.id },
        include: { team: { select: { id: true, name: true, slug: true, plan: true } } },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.consentRecord.findMany({ where: { userId: auth.user.id }, orderBy: { createdAt: 'desc' }, take: 200 }),
      prisma.dataRequest.findMany({ where: { userId: auth.user.id }, orderBy: { createdAt: 'desc' }, take: 100 }),
      prisma.supportTicket.findMany({
        where: { creatorId: auth.user.id },
        include: { messages: { where: { isInternal: false }, orderBy: { createdAt: 'asc' } } },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      prisma.testTask.findMany({
        where: { creatorId: auth.user.id },
        select: { id: true, name: true, status: true, progress: true, createdAt: true, finishedAt: true, project: { select: { name: true, key: true } } },
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
      prisma.comment.findMany({ where: { authorId: auth.user.id }, select: { id: true, body: true, createdAt: true, defect: { select: { title: true } } }, take: 200 }),
      prisma.defect.findMany({ where: { creatorId: auth.user.id }, select: { id: true, title: true, severity: true, status: true, createdAt: true }, take: 200 }),
      prisma.team.findMany({ where: { ownerId: auth.user.id }, select: { id: true, name: true, plan: true, createdAt: true } }),
    ]);

    const exportData = {
      exportedAt: new Date().toISOString(),
      schema: 'testpilot.personal-data.v1',
      user,
      memberships: memberships.map((m) => ({ role: m.role, joinedAt: m.createdAt, team: m.team })),
      ownedTeams: membershipsTeams,
      consentRecords: consents.map((c) => ({ type: c.type, version: c.version, granted: c.granted, createdAt: c.createdAt.toISOString() })),
      dataRequests: dataRequests.map((r) => ({ requestNo: r.requestNo, type: r.type, status: r.status, note: r.note, createdAt: r.createdAt.toISOString(), handledAt: r.handledAt?.toISOString() || null })),
      teammatesSupportTickets: tickets.map((t) => ({
        ticketNo: t.ticketNo,
        subject: t.subject,
        status: t.status,
        createdAt: t.createdAt.toISOString(),
        messages: t.messages.map((m) => ({ body: m.body, createdAt: m.createdAt.toISOString() })),
      })),
      createdTasks: tasks.map((t) => ({ id: t.id, name: t.name, project: t.project.name, status: t.status, progress: t.progress, createdAt: t.createdAt.toISOString() })),
      comments: comments.map((c) => ({ body: c.body, defectTitle: c.defect.title, createdAt: c.createdAt.toISOString() })),
      createdDefects: defects,
    };

    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: 'privacy.data_exported',
      target: `user:${auth.user.id}`,
      metadata: { format: 'json' },
    }).catch(() => undefined);

    const filename = `testpilot-personal-data-${auth.user.id}-${new Date().toISOString().slice(0, 10)}.json`;
    return new NextResponse(JSON.stringify(exportData, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
      },
    });
  });
}
