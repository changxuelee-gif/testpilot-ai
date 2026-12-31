import type { Metadata, Viewport } from 'next';
import { Toaster } from 'sonner';
import './globals.css';
import { getPublicSiteConfig, type PublicSiteConfig } from '@/lib/settings';
import { getEnv } from '@/lib/config';
import { CookieConsent, AnalyticsScripts } from '@/components/domain/analytics';

// 公开页面默认缓存 60 秒；后台保存配置时还会主动触发全站重新验证。
export const revalidate = 60;

const FALLBACK_DESCRIPTION = '开源多端 AI 测试平台，覆盖 Web、APP、小程序、快应用与 API，支持 AI 用例生成、自动化执行、质量门禁、测试报告、缺陷闭环和多租户 RBAC。';

const FALLBACK_SITE: PublicSiteConfig = {
  siteName: 'TestPilot AI',
  siteTagline: '多端 AI 测试与质量闭环平台',
  companyName: 'TestPilot AI',
  companyAddress: '',
  supportEmail: '',
  salesEmail: '',
  servicePhone: '',
  serviceHours: '',
  icpNumber: '',
  policeRecordNumber: '',
  policeRecordUrl: '',
  footerNote: '',
  announcement: '',
  maintenanceNotice: '',
  registrationEnabled: true,
  emailVerificationRequired: false,
  analytics: { enabled: false, consentRequired: true, ga4Id: '', baiduId: '', customHeadHtml: '', customBodyHtml: '' },
  cookieConsent: { enabled: true, title: '', description: '', acceptAllText: '接受全部', rejectNonEssentialText: '仅必要 Cookie' },
  termsVersion: '1.0',
  privacyVersion: '1.0',
  statusPageEnabled: true,
  maintenanceMode: false,
};

async function loadSite(): Promise<PublicSiteConfig> {
  try {
    return await getPublicSiteConfig();
  } catch {
    return FALLBACK_SITE;
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const site = await loadSite();
  const appUrl = getEnv().APP_URL || 'http://localhost:3000';
  const title = `AI测试平台_APP网站小程序自动化测试与质量报告｜${site.siteName}`;
  const description = site.siteTagline ? `${site.siteName}：${site.siteTagline}。${FALLBACK_DESCRIPTION}` : FALLBACK_DESCRIPTION;
  return {
    metadataBase: new URL(appUrl),
    title: { default: title, template: `%s - ${site.siteName}` },
    description,
    applicationName: site.siteName,
    keywords: ['开源AI测试平台', 'AI用例生成', 'APP自动化测试', '网站UI兼容性测试', '小程序测试工具', 'API接口测试', '质量门禁', '测试报告', '缺陷管理', 'CI/CD测试', '多租户测试管理'],
    icons: {
      icon: [
        { url: '/favicon.ico', sizes: 'any' },
        { url: '/favicon-32.png', type: 'image/png', sizes: '32x32' },
        { url: '/favicon-16.png', type: 'image/png', sizes: '16x16' },
        { url: '/icon-192.png', type: 'image/png', sizes: '192x192' },
      ],
      apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
      shortcut: ['/favicon.ico'],
    },
    manifest: '/manifest.webmanifest',
    openGraph: {
      title,
      description,
      type: 'website',
      url: '/',
      siteName: site.siteName,
      locale: 'zh_CN',
      images: [{ url: '/og-cover.png', width: 1200, height: 630, alt: `${site.siteName} 多端 AI 测试与质量闭环平台` }],
    },
    twitter: { card: 'summary_large_image', title, description, images: ['/og-cover.png'] },
    robots: { index: true, follow: true },
  };
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0B1220',
  colorScheme: 'dark',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const site = await loadSite();
  return (
    <html lang="zh-CN" className="dark">
      <body className="min-h-screen bg-canvas font-sans text-ink antialiased">
        {site.announcement ? (
          <div className="border-b border-brand/30 bg-brand/10 px-4 py-2 text-center text-[12.5px] text-blue-100" role="status">
            {site.announcement}
          </div>
        ) : null}
        {children}
        <AnalyticsScripts {...site.analytics} />
        {site.cookieConsent.enabled ? (
          <CookieConsent
            privacyVersion={site.privacyVersion}
            title={site.cookieConsent.title || undefined}
            description={site.cookieConsent.description || undefined}
            acceptAllText={site.cookieConsent.acceptAllText || undefined}
            rejectNonEssentialText={site.cookieConsent.rejectNonEssentialText || undefined}
          />
        ) : null}
        <Toaster
          position="top-right"
          theme="dark"
          toastOptions={{ style: { background: '#111A2E', border: '1px solid #22314D', color: '#EAF1FF' } }}
        />
      </body>
    </html>
  );
}
