/**
 * Gera os ícones PNG do PWA a partir do desenho vetorial da marca,
 * usando o Chromium do Playwright. Uso: npm run icons
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const out = fileURLToPath(new URL('../public/icons/', import.meta.url));
mkdirSync(out, { recursive: true });

const art = (padding, rounded) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="p" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#A8C8E8"/><stop offset="1" stop-color="#B8A6D9"/></linearGradient>
    <radialGradient id="bg" cx="0.3" cy="0.2" r="1"><stop offset="0" stop-color="#2E4A68"/><stop offset="1" stop-color="#17283A"/></radialGradient>
  </defs>
  <rect width="512" height="512" rx="${rounded}" fill="url(#bg)"/>
  <g transform="translate(${padding} ${padding}) scale(${(512 - padding * 2) / 512})">
    <circle cx="240" cy="272" r="104" fill="url(#p)"/>
    <ellipse cx="240" cy="272" rx="176" ry="52" fill="none" stroke="#F2CE78" stroke-width="18" transform="rotate(-18 240 272)"/>
    <path d="M376 104 l13 29 29 13 -29 13 -13 29 -13 -29 -29 -13 29 -13z" fill="#F2CE78"/>
    <circle cx="120" cy="136" r="10" fill="#FAF8F3"/>
    <circle cx="416" cy="368" r="8" fill="#FAF8F3"/>
    <circle cx="96" cy="400" r="6" fill="#FAF8F3" opacity="0.7"/>
  </g>
</svg>`;

const targets = [
  { file: 'icon-192.png', size: 192, padding: 40, rounded: 112 },
  { file: 'icon-512.png', size: 512, padding: 40, rounded: 112 },
  { file: 'icon-maskable-512.png', size: 512, padding: 96, rounded: 0 },
  { file: 'apple-touch-icon.png', size: 180, padding: 56, rounded: 0 },
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const t of targets) {
  await page.setViewportSize({ width: t.size, height: t.size });
  await page.setContent(
    `<html><body style="margin:0;background:transparent">${art(t.padding, t.rounded).replace('<svg ', `<svg width="${t.size}" height="${t.size}" `)}</body></html>`,
  );
  await page.screenshot({ path: out + t.file, omitBackground: true, clip: { x: 0, y: 0, width: t.size, height: t.size } });
  console.log('✓', t.file);
}
await browser.close();
