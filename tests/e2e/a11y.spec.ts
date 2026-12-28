import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { openDemo } from './helpers';

const PAGES = [
  '#/',
  '#/explorar/vertical',
  '#/explorar/categorias',
  '#/painel',
  '#/crescimento',
  '#/dicionario',
  '#/primeiras-vezes',
  '#/neste-dia',
  '#/maquina-do-tempo',
  '#/comparar',
  '#/pessoas',
  '#/pessoas/mae',
  '#/mapa',
  '#/retrospectiva',
  '#/cartas',
  '#/historias',
  '#/pixels',
  '#/memoria/nova',
  '#/dados',
  '#/configuracoes',
];

for (const theme of ['light', 'dark'] as const) {
  test(`acessibilidade (axe) e contraste — tema ${theme === 'light' ? 'claro' : 'escuro'}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    await openDemo(page);
    for (const route of PAGES) {
      await page.goto(`./${route}`);
      await expect(page.locator('main h1').first()).toBeVisible();
      // O contraste é medido no estado final: espera as animações de entrada (opacidade) terminarem.
      await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity));
      await page.waitForTimeout(150);
      const results = await new AxeBuilder({ page: page as unknown as ConstructorParameters<typeof AxeBuilder>[0]['page'] })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
      expect(
        serious.map(
          (v) =>
            `${route} ${v.id}: ${v.nodes
              .slice(0, 3)
              .map((n) => n.target.join(' '))
              .join(' | ')}`,
        ),
        route,
      ).toEqual([]);
    }
  });
}

test('navegação por teclado: pular para o conteúdo, diálogos com Esc e foco visível', async ({ page }) => {
  await openDemo(page);
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Pular para o conteúdo' });
  await expect(skip).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#conteudo, main').first()).toBeVisible();

  await page.getByRole('button', { name: 'Registro rápido' }).first().focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Foco visível em elementos interativos.
  await page.getByRole('link', { name: 'Linhas do tempo' }).first().focus();
  const outline = await page.evaluate(() => {
    const el = document.activeElement as HTMLElement;
    const cs = getComputedStyle(el);
    return cs.outlineStyle !== 'none' || cs.boxShadow !== 'none';
  });
  expect(outline).toBe(true);
});

test('respeita a preferência de redução de movimento', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openDemo(page);
  const reduced = await page.evaluate(() => document.documentElement.classList.contains('reduce-motion') || document.documentElement.dataset.motion === 'reduce');
  expect(reduced).toBe(true);
});
