import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, list, ok, badRequest, getPagination, parseJson } from '@/lib/api/http';
import { requireAuth, getProjectForTeam } from '@/lib/auth/context';
import { writeAudit } from '@/lib/audit';
import { DEFECT_SEVERITIES, CLOSED_DEFECT_STATUSES } from '@/lib/constants';
import { syncDefectToExternal } from '@/lib/integrations/defect-sync';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const attachmentSchema = z.object({
  type: z.string().max(30),
  name: z.string().max(160),
  url: z.string().max(800).optional(),
  description: z.string().max(800).optional(),
});

export async function GET(request: Request) {
  return handle(async () => {
    const auth = await requireAuth(request);
    const { page, pageSize, skip, take, url } = getPagination(request, { page: 1, pageSize: 20 });
    const projectId = url.searchParams.get('projectId');
    const status = url.searchParams.get('status');
    const severity = url.searchParams.get('severity');
    const assigneeId = url.searchParams.get('assigneeId');
    const open = url.searchParams.get('open') === 'true';
    const keyword = url.searchParams.get('q')?.trim();
    if (projectId) await getProjectForTeam(projectId, auth.teamId);

    const where = {
      project: { teamId: auth.teamId },
      ...(projectId ? { projectId } : {}),
      ...(status ? { status } : {}),
      ...(open ? { status: { notIn: [...CLOSED_DEFECT_STATUSES] } } : {}),
      ...(severity ? { severity } : {}),
      ...(assigneeId ? { assigneeId } : {}),
      ...(keyword ? { OR: [{ title: { contains: keyword } }, { description: { contains: keyword } }, { externalKey: { contains: keyword } }] } : {}),
    };
    const [rows, total] = await Promise.all([
      prisma.defect.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: {
          project: { select: { id: true, name: true, key: true } },
          assignee: { select: { id: true, name: true, email: true } },
          creator: { select: { id: true, name: true } },
          result: {
            select: {
              id: true,
              status: true,
              category: true,
              taskId: true,
              task: { select: { id: true, name: true } },
              testCase: { select: { id: true, title: true } },
            },
          },
          _count: { select: { comments: true } },
        },
      }),
      prisma.defect.count({ where }),
    ]);
    const data = rows.map((defect) => ({
      id: defect.id,
      title: defect.title,
      description: defect.description,
      severity: defect.severity,
      status: defect.status,
      externalKey: defect.externalKey,
      externalUrl: defect.externalUrl,
      externalSystem: defect.externalSystem,
      syncError: defect.syncError,
      project: defect.project,
      projectId: defect.projectId,
      assignee: defect.assignee,
      assigneeId: defect.assigneeId,
      creator: defect.creator,
      creatorId: defect.creatorId,
      resultId: defect.resultId,
      result: defect.result,
      commentCount: defect._count.comments,
      attachments: parseJson<Array<Record<string, unknown>>>(defect.attachmentsJson, []),
      createdAt: defect.createdAt.toISOString(),
      updatedAt: defect.updatedAt.toISOString(),
    }));
    return list(data, total, page, pageSize);
  });
}

const createSchema = z.object({
  projectId: z.string().min(1, '请选择所属项目'),
  resultId: z.string().nullable().optional(),
  title: z.string().trim().min(4, '缺陷标题至少 4 个字符').max(160),
  description: z.string().trim().max(5000).default(''),
  reproSteps: z.string().trim().max(5000).default(''),
  expectedResult: z.string().trim().max(2000).default(''),
  actualResult: z.string().trim().max(2000).default(''),
  environment: z.string().trim().max(240).default(''),
  severity: z.enum(DEFECT_SEVERITIES).default('MEDIUM'),
  assigneeId: z.string().nullable().optional(),
  attachments: z.array(attachmentSchema).max(20).default([]),
  sync: z.boolean().default(false),
});

export async function POST(request: Request) {
  return handle(async () => {
    const auth = await requireAuth(request, { permission: 'defect.write' });
    const body = createSchema.parse(await request.json());
    const project = await getProjectForTeam(body.projectId, auth.teamId);

    let resultId: string | null = null;
    if (body.resultId) {
      const result = await prisma.testResult.findFirst({
        where: { id: body.resultId, task: { projectId: project.id, project: { teamId: auth.teamId } } },
        select: { id: true },
      });
      if (!result) throw badRequest('关联的测试结果不存在或不属于该项目');
      resultId = result.id;
    }
    if (body.assigneeId) {
      const member = await prisma.membership.findUnique({
        where: { teamId_userId: { teamId: auth.teamId, userId: body.assigneeId } },
      });
      if (!member) throw badRequest('指派对象不是当前团队成员');
    }

    const created = await prisma.defect.create({
      data: {
        projectId: project.id,
        resultId,
        creatorId: auth.user.id,
        assigneeId: body.assigneeId ?? null,
        title: body.title,
        description: body.description,
        reproSteps: body.reproSteps,
        expectedResult: body.expectedResult,
        actualResult: body.actualResult,
        environment: body.environment,
        severity: body.severity,
        status: 'OPEN',
        attachmentsJson: JSON.stringify(body.attachments),
      },
    });

    let sync: Awaited<ReturnType<typeof syncDefectToExternal>> | null = null;
    let defect = created;
    if (body.sync) {
      sync = await syncDefectToExternal(created);
      if (sync.attempted) {
        defect = await prisma.defect.update({
          where: { id: created.id },
          data: {
            externalKey: sync.success ? sync.externalKey ?? null : created.externalKey,
            externalUrl: sync.success ? sync.externalUrl ?? null : created.externalUrl,
            externalSystem: sync.success ? sync.system ?? null : created.externalSystem,
            syncError: sync.success ? null : sync.error ?? '外部同步失败',
          },
        });
      }
    }

    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: 'defect.created',
      target: `defect:${created.id}`,
      metadata: { title: created.title, severity: created.severity, projectId: project.id, resultId, syncAttempted: sync?.attempted ?? false, syncSuccess: sync?.success ?? false },
    });

    void import('@/lib/integrations/notify')
      .then(({ notifyProjectEvent }) =>
        notifyProjectEvent(project.id, 'defect.created', {
          defectId: defect.id,
          title: defect.title,
          severity: defect.severity,
          project: project.name,
        }),
      )
      .catch((error) => console.error('[notify] defect.created failed', error));

    return ok(
      {
        id: defect.id,
        projectId: defect.projectId,
        resultId: defect.resultId,
        title: defect.title,
        severity: defect.severity,
        status: defect.status,
        assigneeId: defect.assigneeId,
        externalKey: defect.externalKey,
        externalUrl: defect.externalUrl,
        externalSystem: defect.externalSystem,
        syncError: defect.syncError,
        createdAt: defect.createdAt.toISOString(),
        sync,
      },
      201,
    );
  });
}
