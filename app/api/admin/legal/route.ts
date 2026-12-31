import { z } from 'zod';
import { prisma } from '@/lib/db/prisma';
import { handle, ok } from '@/lib/api/http';
import { requirePlatformAdmin, writeAdminAudit } from '@/lib/platform-admin';
import { revalidatePublicSite } from '@/lib/public-revalidation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const upsertSchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z][a-z0-9-]{1,39}$/, '标识需为小写字母、数字或连字符，且以字母开头'),
  title: z.string().trim().min(2, '标题至少 2 个字符').max(120),
  version: z.string().trim().min(1).max(30).default('1.0'),
  effectiveAt: z.string().datetime({ offset: true }).optional(),
  contentMd: z.string().min(20, '正文至少 20 个字符').max(100_000),
  published: z.boolean().default(true),
});

export async function GET(request: Request) {
  return handle(async () => {
    await requirePlatformAdmin(request);
    const docs = await prisma.legalDocument.findMany({ orderBy: { slug: 'asc' } });
    return ok(
      docs.map((doc) => ({
        ...doc,
        effectiveAt: doc.effectiveAt?.toISOString() ?? null,
        createdAt: doc.createdAt.toISOString(),
        updatedAt: doc.updatedAt.toISOString(),
      })),
    );
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const ctx = await requirePlatformAdmin(request, { write: true });
    const body = upsertSchema.parse(await request.json());
    const effectiveAt = body.effectiveAt ? new Date(body.effectiveAt) : new Date();
    const existing = await prisma.legalDocument.findUnique({ where: { slug: body.slug } });
    const doc = existing
      ? await prisma.legalDocument.update({
          where: { id: existing.id },
          data: {
            title: body.title,
            version: body.version,
            effectiveAt,
            contentMd: body.contentMd,
            published: body.published,
            updatedBy: ctx.user.email,
          },
        })
      : await prisma.legalDocument.create({
          data: {
            slug: body.slug,
            title: body.title,
            version: body.version,
            effectiveAt,
            contentMd: body.contentMd,
            published: body.published,
            updatedBy: ctx.user.email,
          },
        });
    await writeAdminAudit({
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      action: existing ? 'legal.updated' : 'legal.created',
      target: `legal:${doc.slug}`,
      metadata: { title: doc.title, version: doc.version, published: doc.published },
      ip: ctx.ip,
    });
    revalidatePublicSite();
    return ok({ ...doc, effectiveAt: doc.effectiveAt?.toISOString() ?? null, createdAt: doc.createdAt.toISOString(), updatedAt: doc.updatedAt.toISOString() });
  });
}
