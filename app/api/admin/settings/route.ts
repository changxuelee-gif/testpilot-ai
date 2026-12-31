import { z } from 'zod';
import { handle, ok, badRequest } from '@/lib/api/http';
import { requirePlatformAdmin, writeAdminAudit } from '@/lib/platform-admin';
import {
  SETTINGS_CATEGORIES,
  getCategorySettingsForAdmin,
  updateCategorySettings,
  type SettingsCategory,
} from '@/lib/settings';
import { revalidatePublicSite } from '@/lib/public-revalidation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CATEGORY_KEYS = Object.keys(SETTINGS_CATEGORIES) as [SettingsCategory, ...SettingsCategory[]];

export async function GET(request: Request) {
  return handle(async () => {
    await requirePlatformAdmin(request);
    const categories = await Promise.all(CATEGORY_KEYS.map((category) => getCategorySettingsForAdmin(category)));
    return ok({
      categories: CATEGORY_KEYS.map((key) => ({
        key,
        label: SETTINGS_CATEGORIES[key].label,
        description: SETTINGS_CATEGORIES[key].description,
      })),
      items: Object.fromEntries(categories.map((item) => [item.category, item])),
    });
  });
}

const putSchema = z.object({
  category: z.enum(CATEGORY_KEYS),
  values: z.record(z.unknown()),
});

export async function PUT(request: Request) {
  return handle(async () => {
    const ctx = await requirePlatformAdmin(request, { write: true });
    const body = putSchema.parse(await request.json());
    try {
      await updateCategorySettings(body.category, body.values, ctx.user.email);
    } catch (error) {
      if (error && typeof error === 'object' && 'issues' in (error as Record<string, unknown>)) {
        throw badRequest('配置项校验失败，请检查填写内容', (error as { issues?: unknown }).issues);
      }
      throw error;
    }
    await writeAdminAudit({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      action: 'settings.updated',
      target: `settings:${body.category}`,
      metadata: { keys: Object.keys(body.values) },
      ip: ctx.ip,
    });
    revalidatePublicSite();
    return ok(await getCategorySettingsForAdmin(body.category));
  });
}
