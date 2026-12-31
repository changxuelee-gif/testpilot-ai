import { prisma } from '@/lib/db/prisma';
import { unauthorized } from '@/lib/api/http';

export interface CiProjectContext {
  projectId: string;
  projectKey: string;
  projectName: string;
  teamId: string;
  tokenPrefix: string | null;
}

/** 通过项目 CI Token（Bearer）识别项目与团队，不依赖浏览器 Cookie */
export async function authenticateCi(request: Request): Promise<CiProjectContext> {
  const header = request.headers.get('authorization') || '';
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match) throw unauthorized('缺少 Authorization: Bearer <项目 Token>');
  const token = match[1].trim();
  if (!token) throw unauthorized('CI Token 不能为空');
  const project = await prisma.project.findUnique({ where: { ciToken: token } });
  if (!project) throw unauthorized('CI Token 无效或已失效，请在集成中心重新获取');
  return {
    projectId: project.id,
    projectKey: project.key,
    projectName: project.name,
    teamId: project.teamId,
    tokenPrefix: project.ciTokenPrefix,
  };
}

export function ciReportUrl(projectId: string, reportId: string) {
  return `/projects/${projectId}/reports/${reportId}`;
}

export function ciPollUrl(taskId: string) {
  return `/api/ci/tasks/${taskId}`;
}
