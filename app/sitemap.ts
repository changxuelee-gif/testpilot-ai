import type { MetadataRoute } from 'next';

const BASE_URL = (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date('2026-12-31T00:00:00.000Z');
  const publicPaths = [
    '/',
    '/features/ai-case-generation',
    '/features/multi-platform-testing',
    '/solutions/ci-cd-testing',
    '/pricing',
    '/sla',
    '/status',
    '/legal/terms',
    '/legal/privacy',
    '/legal/dpa',
    '/legal/cookies',
    '/legal/refund',
    '/docs',
    '/faq',
    '/blog',
    '/blog/quality-report-template-guide',
    '/blog/api-testing-checklist',
    '/blog/ci-cd-integration-guide',
  ];

  return publicPaths.map((path) => ({
    url: `${BASE_URL}${path}`,
    lastModified,
    changeFrequency: path === '/' ? 'weekly' : 'monthly',
    priority: path === '/' ? 1 : path.startsWith('/blog/') ? 0.6 : 0.8,
  }));
}
