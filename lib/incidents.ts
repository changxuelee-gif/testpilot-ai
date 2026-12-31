import { z } from 'zod';

export const incidentSchema = z.object({
  title: z.string().trim().min(4, '标题至少 4 个字符').max(200),
  status: z.enum(['INVESTIGATING', 'IDENTIFIED', 'MONITORING', 'RESOLVED']).default('INVESTIGATING'),
  impact: z.enum(['NONE', 'MINOR', 'MAJOR', 'CRITICAL']).default('MINOR'),
  components: z.array(z.string().trim().max(60)).max(10).default([]),
  body: z.string().trim().min(10, '说明至少 10 个字符').max(10_000),
  startedAt: z.string().datetime({ offset: true }).optional(),
  published: z.boolean().default(true),
});

export const INCIDENT_STATUS_LABELS: Record<string, string> = {
  INVESTIGATING: '调查中',
  IDENTIFIED: '已定位',
  MONITORING: '观察中',
  RESOLVED: '已恢复',
};

export const INCIDENT_IMPACT_LABELS: Record<string, string> = {
  NONE: '无影响',
  MINOR: '轻微',
  MAJOR: '严重',
  CRITICAL: '重大',
};

export function serializeIncident(incident: {
  id: string;
  title: string;
  status: string;
  impact: string;
  componentsJson: string;
  body: string;
  startedAt: Date;
  resolvedAt: Date | null;
  published: boolean;
  createdBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  let components: string[] = [];
  try {
    const parsed = JSON.parse(incident.componentsJson);
    if (Array.isArray(parsed)) components = parsed.map(String);
  } catch {
    components = [];
  }
  return {
    id: incident.id,
    title: incident.title,
    status: incident.status,
    statusLabel: INCIDENT_STATUS_LABELS[incident.status] || incident.status,
    impact: incident.impact,
    impactLabel: INCIDENT_IMPACT_LABELS[incident.impact] || incident.impact,
    components,
    body: incident.body,
    startedAt: incident.startedAt.toISOString(),
    resolvedAt: incident.resolvedAt?.toISOString() ?? null,
    published: incident.published,
    createdBy: incident.createdBy,
    createdAt: incident.createdAt.toISOString(),
    updatedAt: incident.updatedAt.toISOString(),
  };
}
