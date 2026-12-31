// 生成品牌图标、maskable 图标、favicon 与 OG 分享图（1200×630）
// 用法：node scripts/generate-assets.mjs
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const PUBLIC_DIR = path.resolve(process.cwd(), 'public');
await mkdir(PUBLIC_DIR, { recursive: true });

/**
 * 核心图形：深色应用窗口 + 字母 T + 自动驾驶准星 / 执行轨迹
 * 坐标系统一为 512×512，core 位于中央 66% 安全区，便于 maskable 裁切。
 */
function coreGraphic({ mono = false } = {}) {
  const stroke = mono ? '#3B82F6' : 'url(#brandGrad)';
  const accent = mono ? '#3B82F6' : '#22D3EE';
  const letter = mono ? '#3B82F6' : '#EAF1FF';
  return `
    <g id="core">
      <!-- 应用窗口外框 -->
      <rect x="112" y="126" width="288" height="244" rx="34" fill="${mono ? 'none' : 'rgba(17,26,46,0.72)'}" stroke="${stroke}" stroke-width="12"/>
      <!-- 窗口标题栏 -->
      <path d="M132 178 H380" stroke="${stroke}" stroke-width="7" stroke-linecap="round" opacity="0.75"/>
      <circle cx="150" cy="152" r="7" fill="${accent}" opacity="0.9"/>
      <circle cx="176" cy="152" r="7" fill="${accent}" opacity="0.55"/>
      <circle cx="202" cy="152" r="7" fill="${accent}" opacity="0.35"/>
      <!-- 字母 T -->
      <path d="M158 214 H288 V248 H240 V380 H206 V248 H158 Z" fill="${letter}"/>
      <!-- 自动执行准星 + 轨迹 -->
      <circle cx="336" cy="310" r="44" fill="none" stroke="${stroke}" stroke-width="11"/>
      <path d="M336 250 V286 M336 334 V370 M276 310 H312 M360 310 H396" stroke="${accent}" stroke-width="9" stroke-linecap="round"/>
      <circle cx="336" cy="310" r="10" fill="${accent}"/>
      <!-- 执行轨迹：从 T 底部指向准星的虚线弧 -->
      <path d="M236 394 C272 412 318 392 336 356" fill="none" stroke="${accent}" stroke-width="8" stroke-linecap="round" stroke-dasharray="4 16" opacity="0.85"/>
    </g>
  `;
}

function iconSvg({ maskable = false, rounded = true, mono = false } = {}) {
  const defs = mono
    ? ''
    : `<defs>
        <linearGradient id="brandGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#3B82F6"/>
          <stop offset="100%" stop-color="#22D3EE"/>
        </linearGradient>
        <radialGradient id="bgGlow" cx="50%" cy="38%" r="72%">
          <stop offset="0%" stop-color="#16223A"/>
          <stop offset="100%" stop-color="#080D17"/>
        </radialGradient>
      </defs>`;
  const bg = mono
    ? ''
    : rounded
      ? `<rect x="4" y="4" width="504" height="504" rx="118" fill="url(#bgGlow)" stroke="#22314D" stroke-width="6"/>`
      : `<rect x="0" y="0" width="512" height="512" fill="#080D17"/>`;
  const core = maskable
    ? `<g transform="translate(256 256) scale(0.66) translate(-256 -256)">${coreGraphic({ mono })}</g>`
    : `<g transform="translate(256 256) scale(0.82) translate(-256 -256)">${coreGraphic({ mono })}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">${defs}${bg}${core}</svg>`;
}

async function renderPng(svg, size, outputName) {
  await sharp(Buffer.from(svg)).resize(size, size, { fit: 'contain' }).png().toFile(path.join(PUBLIC_DIR, outputName));
}

const standardSvg = iconSvg({});
const maskableSvg = iconSvg({ maskable: true, rounded: false });
const monoSvg = iconSvg({ mono: true, rounded: false });

await writeFile(path.join(PUBLIC_DIR, 'icon.svg'), standardSvg, 'utf8');
await writeFile(path.join(PUBLIC_DIR, 'icon-mono.svg'), monoSvg, 'utf8');

const standardTargets = [
  [1024, 'icon-1024.png'],
  [512, 'icon-512.png'],
  [192, 'icon-192.png'],
  [180, 'apple-touch-icon.png'],
  [32, 'favicon-32.png'],
  [16, 'favicon-16.png'],
];
for (const [size, name] of standardTargets) {
  await renderPng(standardSvg, size, name);
}
await renderPng(maskableSvg, 512, 'icon-maskable-512.png');
await renderPng(maskableSvg, 192, 'icon-maskable-192.png');

// 手工写入 ICO 容器（包含 16/32/48 PNG 图像）
const icoSizes = [16, 32, 48];
const icoImages = [];
for (const size of icoSizes) {
  const buf = await sharp(Buffer.from(standardSvg)).resize(size, size, { fit: 'contain' }).png().toBuffer();
  icoImages.push({ size, buf });
}
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(icoImages.length, 4);
const entries = [];
let offset = 6 + 16 * icoImages.length;
for (const image of icoImages) {
  const entry = Buffer.alloc(16);
  entry.writeUInt8(image.size === 256 ? 0 : image.size, 0);
  entry.writeUInt8(image.size === 256 ? 0 : image.size, 1);
  entry.writeUInt8(0, 2);
  entry.writeUInt8(0, 3);
  entry.writeUInt16LE(1, 4);
  entry.writeUInt16LE(32, 6);
  entry.writeUInt32LE(image.buf.length, 8);
  entry.writeUInt32LE(offset, 12);
  offset += image.buf.length;
  entries.push(entry);
}
await writeFile(path.join(PUBLIC_DIR, 'favicon.ico'), Buffer.concat([header, ...entries, ...icoImages.map((item) => item.buf)]));

// OG 封面图 1200×630
const ogSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="brandGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#3B82F6"/>
      <stop offset="100%" stop-color="#22D3EE"/>
    </linearGradient>
    <radialGradient id="glow" cx="22%" cy="20%" r="80%">
      <stop offset="0%" stop-color="#16223A"/>
      <stop offset="100%" stop-color="#080D17"/>
    </radialGradient>
    <pattern id="grid" width="44" height="44" patternUnits="userSpaceOnUse">
      <path d="M44 0H0V44" fill="none" stroke="#22314D" stroke-width="1" opacity="0.45"/>
    </pattern>
  </defs>
  <rect width="1200" height="630" fill="url(#glow)"/>
  <rect width="1200" height="630" fill="url(#grid)"/>
  <circle cx="1010" cy="120" r="260" fill="#3B82F6" opacity="0.12"/>
  <circle cx="1060" cy="470" r="200" fill="#22D3EE" opacity="0.08"/>

  <g transform="translate(72 66) scale(0.16)">
    <rect x="4" y="4" width="504" height="504" rx="118" fill="#0B1220" stroke="#22314D" stroke-width="6"/>
    ${coreGraphic({})}
  </g>
  <text x="172" y="106" font-family="Inter, PingFang SC, Microsoft YaHei, sans-serif" font-size="34" font-weight="700" fill="#EAF1FF">TestPilot <tspan fill="#22D3EE">AI</tspan></text>

  <text x="72" y="224" font-family="Inter, PingFang SC, Microsoft YaHei, sans-serif" font-size="62" font-weight="700" fill="#EAF1FF" letter-spacing="-1.5">一个平台，完成多端 AI 测试与质量闭环</text>
  <text x="72" y="288" font-family="Inter, PingFang SC, Microsoft YaHei, sans-serif" font-size="25" fill="#94A3B8">覆盖 Web、APP、小程序、快应用与 API：AI 生成用例 · 混合执行 · 质量报告 · 缺陷闭环</text>

  <g font-family="Inter, PingFang SC, Microsoft YaHei, sans-serif" font-size="21">
    <rect x="72" y="344" width="212" height="52" rx="14" fill="#111A2E" stroke="#22314D"/>
    <text x="98" y="377" fill="#EAF1FF">AI 用例生成</text>
    <rect x="300" y="344" width="212" height="52" rx="14" fill="#111A2E" stroke="#22314D"/>
    <text x="326" y="377" fill="#EAF1FF">五类测试结果</text>
    <rect x="528" y="344" width="212" height="52" rx="14" fill="#111A2E" stroke="#22314D"/>
    <text x="554" y="377" fill="#EAF1FF">CI/CD 质量门禁</text>
    <rect x="756" y="344" width="212" height="52" rx="14" fill="#111A2E" stroke="#8B5CF6" stroke-opacity="0.6"/>
    <text x="782" y="377" fill="#DDD6FE">多租户 RBAC</text>
  </g>

  <g>
    <rect x="72" y="438" width="1056" height="132" rx="18" fill="#111A2E" stroke="#22314D"/>
    <text x="100" y="476" font-family="Inter, PingFang SC, Microsoft YaHei, sans-serif" font-size="17" fill="#94A3B8">质量总分</text>
    <text x="100" y="532" font-family="Inter, PingFang SC, Microsoft YaHei, sans-serif" font-size="46" font-weight="700" fill="#22D3EE">92.4</text>
    <text x="286" y="476" font-family="Inter, PingFang SC, Microsoft YaHei, sans-serif" font-size="17" fill="#94A3B8">用例通过率</text>
    <text x="286" y="532" font-family="Inter, PingFang SC, Microsoft YaHei, sans-serif" font-size="46" font-weight="700" fill="#EAF1FF">86.7%</text>
    <text x="512" y="476" font-family="Inter, PingFang SC, Microsoft YaHei, sans-serif" font-size="17" fill="#94A3B8">五类测试</text>
    <text x="512" y="524" font-family="Inter, PingFang SC, Microsoft YaHei, sans-serif" font-size="21" fill="#EAF1FF">功能 · 性能稳定性 · UI 兼容性 · 接口 · 安全隐私</text>
    <rect x="976" y="466" width="126" height="46" rx="12" fill="#22C55E" fill-opacity="0.12" stroke="#22C55E" stroke-opacity="0.45"/>
    <text x="1000" y="497" font-family="Inter, PingFang SC, Microsoft YaHei, sans-serif" font-size="20" fill="#86EFAC">门禁通过</text>
  </g>
  <text x="72" y="606" font-family="Inter, PingFang SC, Microsoft YaHei, sans-serif" font-size="16" fill="#64748B">一站式 AI 测试平台 · 自动生成用例、执行测试并输出质量报告</text>
</svg>`;

await sharp(Buffer.from(ogSvg)).png().toFile(path.join(PUBLIC_DIR, 'og-cover.png'));

console.log('资产已生成到 public/: icon-*.png, icon-maskable-*.png, favicon.ico, og-cover.png, icon.svg, icon-mono.svg');
