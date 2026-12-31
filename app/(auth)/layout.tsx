import Link from 'next/link';
import { getPublicSiteConfig } from '@/lib/settings';

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const site = await getPublicSiteConfig().catch(() => null);
  const siteName = site?.siteName || 'TestPilot AI';
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <header className="border-b border-line">
        <div className="mx-auto flex h-14 max-w-console items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5 text-[15px] font-semibold text-ink">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-brand to-brand-cyan text-[13px] font-bold text-white">T</span>
            {siteName}
          </Link>
          <div className="flex items-center gap-4 text-[12.5px] text-muted">
            <Link href="/pricing" className="hover:text-ink">
              套餐定价
            </Link>
            <Link href="/status" className="hover:text-ink">
              服务状态
            </Link>
            <Link href="/support" className="hover:text-ink">
              客服支持
            </Link>
          </div>
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
        <div className="w-full max-w-[460px] rounded-card border border-line bg-card p-6 shadow-panel sm:p-8">{children}</div>
      </main>
      <footer className="border-t border-line py-4 text-center text-[11.5px] text-slate-500">
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4">
          <span>
            © {new Date().getFullYear()} {site?.companyName || siteName}
          </span>
          <Link href="/legal/terms" className="hover:text-slate-300">
            服务条款
          </Link>
          <Link href="/legal/privacy" className="hover:text-slate-300">
            隐私政策
          </Link>
          <Link href="/legal/cookies" className="hover:text-slate-300">
            Cookie 政策
          </Link>
          {site?.icpNumber ? (
            <a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer" className="hover:text-slate-300">
              {site.icpNumber}
            </a>
          ) : null}
        </div>
      </footer>
    </div>
  );
}
