import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'TestPilot AI 多端测试平台',
    short_name: 'TestPilot',
    description: '一站式AI测试平台，覆盖APP、网站、小程序、快应用与接口，自动生成用例、执行测试并输出质量报告。',
    start_url: '/dashboard',
    display: 'standalone',
    background_color: '#080D17',
    theme_color: '#0B1220',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
