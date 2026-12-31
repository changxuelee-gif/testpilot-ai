'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Cookie, ShieldCheck, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CONSENT_COOKIE } from '@/lib/config';

export function readConsentCookie(): { choice: string; analytics: boolean } | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.split('; ').find((item) => item.startsWith(`${CONSENT_COOKIE}=`));
  if (!match) return null;
  const choice = decodeURIComponent(match.slice(match.indexOf('=') + 1));
  return { choice, analytics: choice === 'all' || choice === 'analytics' };
}

function writeConsentCookie(choice: string) {
  const maxAge = 60 * 60 * 24 * 180;
  document.cookie = `${CONSENT_COOKIE}=${encodeURIComponent(choice)}; path=/; max-age=${maxAge}; SameSite=Lax`;
}

export function CookieConsent({
  privacyVersion = '1.0',
  title,
  description,
  acceptAllText,
  rejectNonEssentialText,
}: {
  privacyVersion?: string;
  title?: string;
  description?: string;
  acceptAllText?: string;
  rejectNonEssentialText?: string;
}) {
  const [visible, setVisible] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setVisible(readConsentCookie() === null);
  }, []);

  const choose = useCallback(
    async (analytics: boolean) => {
      setSaving(true);
      writeConsentCookie(analytics ? 'all' : 'essential');
      try {
        await fetch('/api/consent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ analytics }),
        });
      } catch {
        // 同意记录上报失败不影响本地 Cookie 生效
      }
      setSaving(false);
      setVisible(false);
      window.dispatchEvent(new CustomEvent('tp-consent-changed'));
    },
    [],
  );

  if (!visible) return null;
  return (
    <div
      role="dialog"
      aria-label="Cookie 使用授权"
      className="fixed inset-x-0 bottom-0 z-[60] border-t border-line bg-sidebar/95 px-4 py-3.5 shadow-2xl backdrop-blur-md sm:px-6"
    >
      <div className="mx-auto flex max-w-console flex-wrap items-center gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-card text-brand-cyan">
            <Cookie className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <div className="text-[13px] font-semibold text-ink">{title || '我们使用 Cookie 保障站点运行并改进体验'}</div>
            <p className="mt-0.5 text-[12px] leading-relaxed text-muted">
              {description ||
                '必要 Cookie 用于登录会话与安全校验；分析类 Cookie 仅在您同意后启用，用于统计访问与优化产品。'}
              <Link href="/legal/cookies" className="ml-1 text-blue-300 hover:text-cyan-300">
                Cookie 政策
              </Link>
              <span className="mx-1 text-slate-600">·</span>
              <Link href="/legal/privacy" className="text-blue-300 hover:text-cyan-300">
                隐私政策 v{privacyVersion}
              </Link>
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button variant="outline" size="sm" disabled={saving} onClick={() => choose(false)}>
            {rejectNonEssentialText || '仅必要 Cookie'}
          </Button>
          <Button size="sm" disabled={saving} onClick={() => choose(true)}>
            <ShieldCheck className="h-3.5 w-3.5" /> {acceptAllText || '接受全部'}
          </Button>
        </div>
      </div>
    </div>
  );
}

interface AnalyticsProps {
  enabled: boolean;
  consentRequired: boolean;
  ga4Id: string;
  baiduId: string;
  customHeadHtml: string;
  customBodyHtml: string;
}

export function AnalyticsScripts(props: AnalyticsProps) {
  const { enabled, consentRequired, ga4Id, baiduId, customHeadHtml, customBodyHtml } = props;
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const refresh = () => {
      if (!consentRequired) {
        setAllowed(true);
        return;
      }
      const consent = readConsentCookie();
      setAllowed(Boolean(consent?.analytics));
    };
    refresh();
    window.addEventListener('tp-consent-changed', refresh);
    return () => window.removeEventListener('tp-consent-changed', refresh);
  }, [enabled, consentRequired]);

  useEffect(() => {
    if (!allowed) return;
    const cleanups: Array<() => void> = [];

    if (/^G-[A-Z0-9]{6,}$/i.test(ga4Id)) {
      const script = document.createElement('script');
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga4Id)}`;
      document.head.appendChild(script);
      const inline = document.createElement('script');
      inline.text = `window.dataLayer = window.dataLayer || []; function gtag(){dataLayer.push(arguments);} gtag('js', new Date()); gtag('config', '${ga4Id}');`;
      document.head.appendChild(inline);
      cleanups.push(() => {
        script.remove();
        inline.remove();
      });
    }

    if (/^[a-f0-9]{20,40}$/i.test(baiduId)) {
      const inline = document.createElement('script');
      inline.text = `var _hmt = _hmt || []; (function() { var hm = document.createElement('script'); hm.src = "https://hm.baidu.com/hm.js?${baiduId}"; var s = document.getElementsByTagName('script')[0]; s.parentNode.insertBefore(hm, s); })();`;
      document.head.appendChild(inline);
      cleanups.push(() => inline.remove());
    }

    return () => cleanups.forEach((fn) => fn());
  }, [allowed, ga4Id, baiduId]);

  if (!enabled || !allowed) {
    return (
      <div data-analytics="pending" className="hidden">
        <X className="hidden" />
      </div>
    );
  }

  return (
    <>
      {customHeadHtml ? <div data-custom-head dangerouslySetInnerHTML={{ __html: customHeadHtml }} /> : null}
      {customBodyHtml ? <div data-custom-body dangerouslySetInnerHTML={{ __html: customBodyHtml }} /> : null}
    </>
  );
}
