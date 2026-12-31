import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, ok } from '@/lib/api/http';
import { requireAuth, getProjectForTeam } from '@/lib/auth/context';
import { writeAudit } from '@/lib/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const auth = await requireAuth(request);
    const project = await getProjectForTeam(params.id, auth.teamId);
    const [applicationCount, caseCount, taskCount, openDefectCount, latestReports] = await Promise.all([
      prisma.application.count({ where: { projectId: project.id } }),
      prisma.testCase.count({ where: { projectId: project.id } }),
      prisma.testTask.count({ where: { projectId: project.id } }),
      prisma.defect.count({ where: { projectId: project.id, status: { notIn: ['CLOSED', 'RESOLVED'] } } }),
      prisma.report.findMany({
        where: { projectId: project.id },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: { id: true, score: true, createdAt: true, shareToken: true, task: { select: { name: true } } },
      }),
    ]);
    return ok({
      id: project.id,
      name: project.name,
      description: project.description,
      key: project.key,
      qualityThreshold: project.qualityThreshold,
      ciTokenPrefix: project.ciTokenPrefix,
      createdAt: project.createdAt.toISOString(),
      counts: {
        applications: applicationCount,
        testCases: caseCount,
        tasks: taskCount,
        openDefects: openDefectCount,
        reports: latestReports.length,
      },
      latestReports: latestReports.map((report) => ({
        id: report.id,
        score: report.score,
        createdAt: report.createdAt.toISOString(),
        taskName: report.task.name,
      })),
    });
  });
}

const patchSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().max(600).optional(),
  qualityThreshold: z.coerce.number().min(0).max(100).optional(),
});

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const auth = await requireAuth(request, { permission: 'project.create' });
    const project = await getProjectForTeam(params.id, auth.teamId);
    const body = patchSchema.parse(await request.json());
    const updated = await prisma.project.update({
      where: { id: project.id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.qualityThreshold !== undefined ? { qualityThreshold: body.qualityThreshold } : {}),
      },
    });
    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: 'project.updated',
      target: `project:${project.id}`,
      metadata: { fields: Object.keys(body) },
    });
    return ok({
      id: updated.id,
      name: updated.name,
      description: updated.description,
      key: updated.key,
      qualityThreshold: updated.qualityThreshold,
      updatedAt: updated.updatedAt.toISOString(),
    });
  });
}

export async function DELETE(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const auth = await requireAuth(request, { permission: 'project.delete' });
    const project = await getProjectForTeam(params.id, auth.teamId);
    await prisma.project.delete({ where: { id: project.id } });
    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: 'project.deleted',
      target: `project:${project.id}`,
      metadata: { name: project.name, key: project.key },
    });
    return ok({ deleted: true, id: project.id });
  });
}
