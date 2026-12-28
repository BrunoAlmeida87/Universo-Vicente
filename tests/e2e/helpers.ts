import { expect, type Page } from '@playwright/test';

/** Coleta erros de página e de console para verificar ao final de cada teste. */
export function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  return errors;
}

export async function openDemo(page: Page) {
  await page.goto('./');
  await page.getByRole('button', { name: 'Abrir demonstração' }).click();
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
