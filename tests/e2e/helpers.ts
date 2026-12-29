import { fileURLToPath } from 'node:url';
import { expect, type BrowserContext, type Page } from '@playwright/test';

/** Estrutura fictícia no formato do arquivo de dados do site. */
export const SITE_FIXTURE = fileURLToPath(new URL('../../src/test/fixtures/estrutura-marcos.exemplo.json', import.meta.url));

/**
 * Os testes nunca usam o arquivo de dados real: a rota `dados/vicente.json` devolve a
 * estrutura fictícia (ou o conteúdo informado). `context.route` também intercepta os
 * pedidos feitos pelo service worker.
 */
export async function useFictionalSiteData(context: BrowserContext, body?: string) {
  await context.unrouteAll({ behavior: 'ignoreErrors' });
  await context.route('**/dados/vicente.json', (route) =>
    body ? route.fulfill({ body, contentType: 'application/json' }) : route.fulfill({ path: SITE_FIXTURE, contentType: 'application/json' }),
  );
}

/** Coleta erros de página e de console para verificar ao final de cada teste. */
export function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  return errors;
}

/** Abre a demonstração pelas Configurações e recarrega na tela inicial (o site lembra o espaço escolhido). */
export async function openDemo(page: Page) {
  await page.goto('./#/configuracoes');
  await page.getByRole('button', { name: 'Abrir demonstração' }).click();
  await expect(page.getByRole('button', { name: 'Voltar para os dados do Vicente' })).toBeVisible();
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
  await expect(
    page
      .getByText(/Modo demonstração|Demonstração · dados fictícios/)
      .filter({ visible: true })
      .first(),
  ).toBeVisible();
}

export async function noHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, 'conteúdo maior que a largura da tela').toBeLessThanOrEqual(1);
}
