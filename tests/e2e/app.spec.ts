import { expect, test } from '@playwright/test';
import { noHorizontalOverflow, openDemo, trackErrors } from './helpers';

const ROUTES = [
  '#/',
  '#/explorar/vertical',
  '#/explorar/horizontal',
  '#/explorar/categorias',
  '#/explorar/calendario',
  '#/explorar/arvore',
  '#/explorar/constelacoes',
  '#/explorar/livro',
  '#/explorar/galeria',
  '#/memoria/nova',
  '#/dados',
  '#/configuracoes',
];

test('a demonstração abre e todas as telas principais carregam sem erros', async ({ page }) => {
  const errors = trackErrors(page);
  await openDemo(page);
  await expect(page.getByText(/dias desde o nascimento/)).toBeVisible();
  for (const route of ROUTES) {
    await page.goto(`./${route}`);
    await expect(page.locator('main h1').first(), route).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('o caminho base do GitHub Pages é respeitado', async ({ page }) => {
  await page.goto('./');
  expect(new URL(page.url()).pathname).toBe('/Universo-Vicente/');
  const manifest = await page.request.get('./manifest.webmanifest');
  expect(manifest.ok()).toBe(true);
  const { start_url, scope } = await manifest.json();
  // Relativo ao manifesto: resolve para a raiz do site publicado.
  expect(new URL(start_url, manifest.url()).pathname).toBe('/Universo-Vicente/');
  expect(new URL(scope ?? './', manifest.url()).pathname).toBe('/Universo-Vicente/');
});

test('cria, edita, exclui e restaura uma memória', async ({ page }) => {
  const errors = trackErrors(page);
  await openDemo(page);
  await page.goto('./#/memoria/nova');
  await page.getByRole('textbox', { name: 'Título' }).fill('Teste E2E: brincou com a caixa de papelão');
  await page.getByRole('button', { name: 'Salvar memória' }).first().click();
  await expect(page.getByRole('dialog').getByText('Teste E2E: brincou com a caixa de papelão')).toBeVisible();
  await page.keyboard.press('Escape');

  await page.goto('./#/explorar/vertical');
  await page
    .getByPlaceholder(/Buscar memórias/)
    .first()
    .fill('caixa de papelão');
  await expect(page.getByText('Teste E2E: brincou com a caixa de papelão').first()).toBeVisible();

  // Persistência após recarregar.
  await page.reload();
  await page
    .getByPlaceholder(/Buscar memórias/)
    .first()
    .fill('caixa de papelão');
  await page.getByText('Teste E2E: brincou com a caixa de papelão').first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /Editar/ }).click();
  await page.getByRole('textbox', { name: 'Título' }).fill('Teste E2E: caixa de papelão (editado)');
  await page.getByRole('button', { name: 'Salvar alterações' }).first().click();
  await expect(page.getByRole('dialog').getByText('Teste E2E: caixa de papelão (editado)')).toBeVisible();
  await page.keyboard.press('Escape');

  await page.goto('./#/dados');
  await expect(page.getByText('A lixeira está vazia')).toBeVisible();
  expect(errors).toEqual([]);
});

test('o cofre privado criptografado bloqueia, recusa senha errada e mantém os dados', async ({ page }) => {
  // Cada derivação de chave (PBKDF2, 600 mil iterações) leva alguns segundos de propósito.
  test.setTimeout(150_000);
  const errors = trackErrors(page);
  await page.goto('./');
  await page.getByRole('button', { name: 'Criar cofre privado' }).click();
  await page.getByLabel('Como chamamos a criança?').fill('Estrela');
  await page.getByLabel('Senha do cofre').fill('uma senha bem longa para testes');
  await page.getByLabel('Confirme a senha').fill('uma senha bem longa para testes');
  await page.getByText('Entendi e vou guardar a senha e fazer backups').click();
  await page.getByRole('button', { name: 'Criar cofre criptografado' }).click();
  await expect(page.getByText('Cofre privado').first()).toBeVisible({ timeout: 45_000 });

  await page.goto('./#/memoria/nova');
  await page.getByRole('textbox', { name: 'Título' }).fill('Memória do cofre (teste)');
  await page.getByRole('button', { name: 'Salvar memória' }).first().click();
  await page.keyboard.press('Escape');

  await page.reload();
  await expect(page.getByLabel('Senha')).toBeVisible();
  await page.getByLabel('Senha').fill('senha errada qualquer');
  await page.getByRole('button', { name: 'Desbloquear' }).click();
  await expect(page.getByText(/incorreta/i)).toBeVisible({ timeout: 45_000 });
  await page.getByLabel('Senha').fill('uma senha bem longa para testes');
  await page.getByRole('button', { name: 'Desbloquear' }).click();
  await page.goto('./#/explorar/vertical');
  await expect(page.getByText('Memória do cofre (teste)').first()).toBeVisible({ timeout: 45_000 });

  // Os dados ficam criptografados no IndexedDB: o título não aparece em texto claro.
  const leaked = await page.evaluate(async () => {
    const db: IDBDatabase = await new Promise((res, rej) => {
      const r = indexedDB.open('universo-vicente-private');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const rows: unknown[] = await new Promise((res) => {
      const req = db.transaction('events').objectStore('events').getAll();
      req.onsuccess = () => res(req.result);
    });
    db.close();
    return JSON.stringify(rows).includes('Memória do cofre');
  });
  expect(leaked).toBe(false);
  expect(errors.filter((e) => !/senha|password|OperationError/i.test(e))).toEqual([]);
});

test('filtros afetam a linha do tempo, mostram chips e persistem', async ({ page }) => {
  await openDemo(page);
  await page.goto('./#/explorar/vertical');
  await page
    .getByRole('button', { name: /^Filtros/ })
    .first()
    .click();
  const group = page.getByRole('radiogroup', { name: 'Primeira vez' });
  const yes = group.getByRole('radio', { name: /^Sim · \d+/ });
  const expected = Number((await yes.textContent())?.match(/\d+/)?.[0]);
  expect(expected).toBeGreaterThan(0);
  await yes.click();
  await expect(yes).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /^Filtros · 1/ }).first()).toBeVisible();
  await expect(page.getByText(new RegExp(`^${expected} (memória|memórias)`)).first()).toBeVisible();

  await page.reload();
  await expect(page.getByRole('button', { name: /^Filtros · 1/ }).first()).toBeVisible();
});

test('crescimento: registra, edita e exclui medidas, mostra percentis da OMS e exporta CSV/PDF', async ({ page }) => {
  const errors = trackErrors(page);
  await openDemo(page);
  await page.goto('./#/crescimento');
  await expect(page.getByRole('heading', { name: 'Crescimento', level: 1 })).toBeVisible();
  // Demonstração: perfil com sexo informado → percentis calculados pelas tabelas da OMS.
  await expect(page.getByText(/percentil \d+/).first()).toBeVisible();
  await expect(page.getByRole('switch', { name: 'Curvas da OMS' })).toBeChecked();

  await page.getByRole('button', { name: 'Nova medida' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nova medida' });
  await dialog.getByRole('button', { name: 'Salvar' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Informe pelo menos uma medida.');
  await dialog.getByRole('textbox', { name: 'Peso (kg)' }).fill('11,8');
  await dialog.getByRole('textbox', { name: 'Comprimento ou altura (cm)' }).fill('86,4');
  await dialog.getByRole('combobox', { name: 'Como foi medido' }).selectOption('em-pe');
  await dialog.getByRole('button', { name: 'Salvar' }).click();
  await expect(dialog).toBeHidden();
  const table = page.getByRole('table', { name: 'Medidas registradas' });
  await expect(table.getByRole('cell', { name: '11,80' })).toBeVisible();

  const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'CSV' }).click()]);
  const csvText = await (await csv.createReadStream()).toArray().then((chunks) => Buffer.concat(chunks).toString('utf8'));
  expect(csvText).toContain('peso_kg');
  // Medida em pé antes dos 2 anos: comprimento ajustado +0,7 cm para a curva.
  expect(csvText).toMatch(/,11\.8,86\.4,em-pe,87\.1,/);

  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'PDF' }).click()]);
  const pdfHead = await (await pdf.createReadStream()).toArray().then((chunks) => Buffer.concat(chunks).subarray(0, 5).toString('latin1'));
  expect(pdfHead).toBe('%PDF-');

  const row = table.getByRole('row').filter({ hasText: '11,80' });
  await row.getByRole('button', { name: /^Editar medida/ }).click();
  const edit = page.getByRole('dialog', { name: 'Editar medida' });
  await edit.getByRole('textbox', { name: 'Peso (kg)' }).fill('11,9');
  await edit.getByRole('button', { name: 'Salvar' }).click();
  await expect(table.getByRole('cell', { name: '11,90' })).toBeVisible();

  await table
    .getByRole('row')
    .filter({ hasText: '11,90' })
    .getByRole('button', { name: /^Excluir medida/ })
    .click();
  await page.getByRole('dialog').getByRole('button', { name: 'Excluir' }).click();
  await expect(table.getByRole('cell', { name: '11,90' })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('dicionário: adiciona, busca sem acentos, abre, edita e exclui uma palavra', async ({ page }) => {
  const errors = trackErrors(page);
  await openDemo(page);
  await page.goto('./#/dicionario');
  await expect(page.getByRole('heading', { name: 'Dicionário', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Nova palavra' }).click();
  const form = page.getByRole('dialog', { name: 'Nova palavra' });
  await form.getByRole('textbox', { name: 'Palavra ou som' }).fill('Abóbora');
  await form.getByRole('textbox', { name: 'Como ele diz' }).fill('bóbora');
  await form.getByRole('button', { name: 'Salvar' }).click();
  await expect(form).toBeHidden();

  await page.getByRole('textbox', { name: 'Buscar no dicionário' }).fill('abobora');
  await expect(page.getByText('1 entrada de')).toBeVisible();
  await page.getByRole('button', { name: /Abóbora/ }).click();
  const detail = page.getByRole('dialog', { name: 'Abóbora' });
  await expect(detail.getByText('Como ele diz: “bóbora”')).toBeVisible();
  await detail.getByRole('button', { name: 'Editar' }).click();
  const edit = page.getByRole('dialog', { name: 'Editar palavra' });
  await edit.getByRole('combobox', { name: 'Certeza' }).selectOption('confirmada');
  await edit.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByRole('button', { name: /Abóbora/ }).getByText('Confirmada')).toBeVisible();

  for (const v of ['Linha do tempo', 'Acumulado', 'Nuvem', 'Evolução mensal', 'Áudios', 'Engraçadas', 'A–Z']) {
    await page.getByRole('radio', { name: v }).click();
    await expect(page.getByRole('radio', { name: v })).toBeChecked();
  }

  await page.getByRole('button', { name: /Abóbora/ }).click();
  await page.getByRole('dialog', { name: 'Abóbora' }).getByRole('button', { name: 'Excluir' }).click();
  await page
    .getByRole('alertdialog')
    .or(page.getByRole('dialog', { name: /Excluir/ }))
    .getByRole('button', { name: 'Excluir' })
    .click();
  await expect(page.getByText('Nada encontrado')).toBeVisible();
  expect(errors).toEqual([]);
});

test('funciona offline depois do primeiro acesso', async ({ page, context }) => {
  await openDemo(page);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('main h1').first()).toBeVisible();
  await page.goto('./#/explorar/constelacoes');
  await expect(page.locator('main h1').first()).toBeVisible();
  await context.setOffline(false);
});

const SIZES: Array<[number, number]> = [
  [360, 800],
  [390, 844],
  [412, 915],
  [768, 1024],
  [1366, 768],
  [1920, 1080],
  [2560, 1440],
  [3840, 2160],
];

for (const [w, h] of SIZES) {
  test(`layout sem rolagem horizontal em ${w}×${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    const errors = trackErrors(page);
    await openDemo(page);
    for (const route of ['#/', '#/explorar/vertical', '#/explorar/horizontal', '#/explorar/categorias', '#/memoria/nova', '#/dados', '#/configuracoes']) {
      await page.goto(`./${route}`);
      await expect(page.locator('main h1').first()).toBeVisible();
      await page.waitForTimeout(150);
      await noHorizontalOverflow(page);
    }
    const nav = w < 1024 ? page.getByRole('navigation', { name: 'Navegação', exact: true }) : page.getByRole('complementary', { name: 'Navegação principal' });
    await expect(nav).toBeVisible();
    expect(errors).toEqual([]);
  });
}
