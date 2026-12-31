import type { MetadataRoute } from 'next';

const BASE_URL = (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/api/',
          '/admin',
          '/admin/',
          '/dashboard',
          '/dashboard/',
          '/projects',
          '/projects/',
          '/tasks/',
          '/cases/',
          '/apps/',
          '/reports/',
          '/defects/',
          '/devices',
          '/integrations',
          '/billing',
          '/support',
          '/support/',
          '/share/',
          '/settings/',
          '/login',
          '/register',
          '/forgot-password',
          '/reset-password',
          '/verify-email',
        ],
      },
    ],
    sitemap: `${BASE_URL}/sitemap.xml`,
    host: BASE_URL,
  };
}
