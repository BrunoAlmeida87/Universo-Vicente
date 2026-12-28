import { defineConfig, devices } from '@playwright/test';

/**
 * Testes de ponta a ponta contra o build de produção, servido no mesmo caminho
 * base do GitHub Pages (/Universo-Vicente/), com CSP e service worker reais.
 */
const BASE_PATH = '/Universo-Vicente/';
const PORT = 4173;

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}${BASE_PATH}`,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    trace: 'off',
    ...devices['Desktop Chrome'],
  },
  projects: [{ name: 'chromium' }],
  webServer: {
    command: `npx vite build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}${BASE_PATH}`,
    env: { VITE_BASE: BASE_PATH },
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
