import { z } from 'zod';
import { handle, ok } from '@/lib/api/http';
import { requireAuth, getProjectForTeam } from '@/lib/auth/context';
import { loadExampleBundle } from '@/lib/examples';
import { writeAudit } from '@/lib/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const schema = z.object({ projectId: z.string().min(1) });

export async function POST(request: Request) {
  return handle(async () => {
    const auth = await requireAuth(request, { permission: 'asset.write' });
    const body = schema.parse(await request.json());
    const project = await getProjectForTeam(body.projectId, auth.teamId);
    const result = await loadExampleBundle(project.id);
    await writeAudit({
      teamId: auth.teamId,
      actorId: auth.user.id,
      action: 'examples.loaded',
      target: `project:${project.id}`,
      metadata: { apps: result.apps, cases: result.cases },
    });
    return ok(result, 201);
  });
}
