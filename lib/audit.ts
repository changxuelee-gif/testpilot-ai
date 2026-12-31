import { prisma } from '@/lib/db/prisma';

export interface AuditInput {
  teamId: string;
  actorId?: string | null;
  action: string;
  target: string;
  metadata?: Record<string, unknown>;
}

export async function writeAudit(input: AuditInput) {
  try {
    await prisma.auditLog.create({
      data: {
        teamId: input.teamId,
        actorId: input.actorId ?? null,
        action: input.action,
        target: input.target,
        metadataJson: JSON.stringify(input.metadata ?? {}),
      },
    });
  } catch (error) {
    console.error('[audit] failed to write log', error);
  }
}
