import { z } from 'zod';
import { forbidden } from '@/lib/api/http';

export function assertBillingRole(role: string) {
  if (role !== 'OWNER' && role !== 'ADMIN') {
    throw forbidden('仅团队所有者或管理员可操作计费与订阅');
  }
}

export const planLimitsSchema = z.object({
  projects: z.coerce.number().int().min(-1),
  members: z.coerce.number().int().min(-1),
  apps: z.coerce.number().int().min(-1),
  cases: z.coerce.number().int().min(-1),
  tasksPerMonth: z.coerce.number().int().min(-1),
  aiPerMonth: z.coerce.number().int().min(-1),
  apiRunsPerDay: z.coerce.number().int().min(-1),
});
