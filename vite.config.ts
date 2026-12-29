import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import type { Plugin } from 'vite';
import { fileURLToPath, URL } from 'node:url';
import { readFileSync } from 'node:fs';

/**
 * Caminho base automático para o GitHub Pages.
 * - Em GitHub Actions, GITHUB_REPOSITORY = "dono/Nome-Do-Repositorio" → base "/Nome-Do-Repositorio/".
 * - Repositórios "dono.github.io" são publicados na raiz → base "/".
 * - Pode ser sobrescrito com a variável VITE_BASE (ex.: VITE_BASE=/ para domínio próprio).
 */
function resolveBase(): string {
  if (process.env.VITE_BASE) return process.env.VITE_BASE;
  const repo = process.env.GITHUB_REPOSITORY?.split('/')[1];
  if (!repo || repo.endsWith('.github.io')) return '/';
  return `/${repo}/`;
}

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8')) as {
  version: string;
};

/**
 * Política de segurança de conteúdo (somente no build de produção).
 * - Nenhum script de terceiros; conexões apenas com a própria origem.
 * - Imagens externas permitidas somente para o mapa-base opcional (OpenStreetMap),
 *   usado apenas com consentimento explícito na página do mapa.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data: https://tile.openstreetmap.org",
  "media-src 'self' blob: data:",
  "font-src 'self' data:",
  // blob:/data: são locais (exportar imagens com fotos do aparelho); nada sai para a rede.
  "connect-src 'self' blob: data:",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');

function cspPlugin(): Plugin {
  return {
    name: 'uv-csp',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`);
    },
  };
}

export default defineConfig({
  base: resolveBase(),
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0, 10)),
  },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  plugins: [
    cspPlugin(),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/*.png', 'icons/*.svg', 'favicon.svg'],
      manifest: {
        id: './',
        name: 'Universo Vicente',
        short_name: 'Universo',
        description: 'A história das minhas primeiras vezes — álbum da família que funciona offline.',
        lang: 'pt-BR',
        dir: 'ltr',
        start_url: './',
        scope: './',
        display: 'standalone',
        display_override: ['window-controls-overlay', 'standalone'],
        orientation: 'any',
        background_color: '#FAF8F3',
        theme_color: '#243B53',
        categories: ['lifestyle', 'photo', 'productivity'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Nova memória', short_name: 'Nova', url: './#/memoria/nova' },
          { name: 'Linha do tempo', short_name: 'Timeline', url: './#/explorar/vertical' },
          { name: 'Painel', short_name: 'Painel', url: './#/painel' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,json,webmanifest,mp4}'],
        // O arquivo de dados do site fica fora do pré-cache: é buscado na rede a cada abertura
        // (para que uma atualização chegue logo) e só vem do cache quando não há conexão.
        globIgnores: ['**/*-vietnamese-*', '**/*-cyrillic*', '**/*-greek*', '**/dados/**'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        // Nenhuma rota externa é cacheada: mapas-base de terceiros só são usados com consentimento
        // e não são armazenados pelo service worker.
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.includes('/dados/') && url.pathname.endsWith('.json'),
            handler: 'NetworkFirst',
            options: { cacheName: 'dados-do-site', networkTimeoutSeconds: 5, expiration: { maxEntries: 4 } },
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler|react-router)[\\/]/ },
            { name: 'charts', test: /node_modules[\\/](recharts|victory-vendor|d3-.*|decimal\.js-light|@reduxjs|reselect|immer|redux)[\\/]/ },
            { name: 'motion', test: /node_modules[\\/](motion|framer-motion|motion-dom|motion-utils)[\\/]/ },
          ],
        },
      },
    },
  },
  server: { port: 5173, host: true },
  preview: { port: 4173, host: true },
});
