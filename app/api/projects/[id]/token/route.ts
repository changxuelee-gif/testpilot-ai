import { prisma } from '@/lib/db/prisma';
import { handle, ok } from '@/lib/api/http';
import { requireAuth, getProjectForTeam } from '@/lib/auth/context';
import { generateProjectToken, tokenPrefix } from '@/lib/security/crypto';
import { writeAudit } from '@/lib/audit';
import { getEnv } from '@/lib/config';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const auth = await requireAuth(request, { permission: 'token.manage' });
    const project = await getProjectForTeam(params.id, auth.teamId);
    return ok({
      projectId: project.id,
      projectKey: project.key,
      hasToken: Boolean(project.ciToken),
      token: project.ciToken,
      prefix: project.ciTokenPrefix,
      appUrl: getEnv().APP_URL.replace(/\/$/, ''),
      note: 'CI Token 仅向 OWNER/ADMIN 展示，请妥善保管，切勿提交到代码仓库。',
    });
  });
}

export async function POST(request: Request, { params }: { params: { id: string } }) {
  return handle(async () => {
    const auth = await requireAuth(request, { permission: 'token.manage' });
    const project = await getProjectForTeam(params.id, auth.teamId);
    const token = generateProjectToken();
    const updated = await prisma.project.update({
      where: { id: project.id },
      data: { ciToken: token, ciTokenPrefix: tokenPrefix(token) },
    });
    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: 'token.rotated',
      target: `project:${project.id}`,
      metadata: { prefix: updated.ciTokenPrefix },
    });
    return ok(
      {
        projectId: project.id,
        projectKey: project.key,
        token,
        prefix: updated.ciTokenPrefix,
        appUrl: getEnv().APP_URL.replace(/\/$/, ''),
        note: '旧 Token 已立即失效，请同步更新 CI 流水线密钥配置。',
      },
      201,
    );
  });
}
