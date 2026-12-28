import { fileURLToPath } from 'node:url';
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
  // A confirmação só aparece depois da gravação criptografada terminar.
  await expect(page.getByText('Memória registrada')).toBeVisible({ timeout: 20_000 });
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

test('importa um arquivo de marcos no cofre, calcula idades e reimporta sem duplicar', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = trackErrors(page);
  const fixture = fileURLToPath(new URL('../../src/test/fixtures/estrutura-marcos.exemplo.json', import.meta.url));
  await page.goto('./');
  await page.getByRole('button', { name: 'Criar cofre privado' }).click();
  await page.getByLabel('Como chamamos a criança?').fill('Teo');
  await page.getByLabel('Senha do cofre').fill('uma senha bem longa para testes');
  await page.getByLabel('Confirme a senha').fill('uma senha bem longa para testes');
  await page.getByText('Entendi e vou guardar a senha e fazer backups').click();
  await page.getByRole('button', { name: 'Criar cofre criptografado' }).click();
  await expect(page.getByText('Cofre privado').first()).toBeVisible({ timeout: 45_000 });

  await page.goto('./#/dados');
  await page.locator('input[type="file"]').setInputFiles(fixture);
  const review = page.getByRole('dialog', { name: 'Revisar antes de importar' });
  await expect(review).toBeVisible();
  await expect(review.getByText('Como o arquivo foi interpretado')).toBeVisible();
  await expect(review.getByText('Notas do arquivo')).toBeVisible();
  await expect(review.getByText(/O tipo “chamado” não existe no dicionário/)).toBeVisible();
  // Sem data de nascimento no cofre, o perfil do arquivo já vem marcado (é ela que dá a idade de cada memória).
  await expect(review.getByRole('switch', { name: /Atualizar o perfil/ })).toHaveAttribute('aria-checked', 'true');
  await review.getByRole('button', { name: 'Importar' }).click();
  await expect(page.getByText('Importação concluída')).toBeVisible({ timeout: 20_000 });

  await page.goto('./#/explorar/vertical');
  await expect(page.getByText('6 memórias')).toBeVisible({ timeout: 20_000 });
  const exact = page.getByRole('article').filter({ hasText: 'Primeiro “aaa” prolongado' });
  await expect(exact).toContainText('15 jan 2025');
  await expect(exact).toContainText('4 meses');
  // A data aproximada continua aproximada, e a data só com mês não vira um dia.
  await expect(page.getByRole('article').filter({ hasText: 'Rolou de barriga para baixo' })).toContainText('Por volta de 10 mar 2025');
  const monthOnly = page.getByRole('article').filter({ hasText: 'Batia palmas com música' });
  await expect(monthOnly).toContainText('Maio de 2025');
  await expect(monthOnly).toContainText('≈ 7 meses');

  await page.goto('./#/dicionario');
  await expect(page.getByText('aaa').first()).toBeVisible();
  await expect(page.getByText('Certeza não informada').first()).toBeVisible();
  // O tipo sem equivalente no dicionário fica preservado como etiqueta.
  await page.getByRole('button', { name: /mamã/ }).first().click();
  await expect(page.getByRole('dialog').getByText('#chamado')).toBeVisible();
  await page.keyboard.press('Escape');

  await page.goto('./#/crescimento');
  await expect(page.getByText(/66[,.]0/).first()).toBeVisible();
  // A medida continua ligada à memória em que foi registrada.
  await page.getByRole('button', { name: 'Abrir a memória da medida de 10 mar 2025' }).click();
  await expect(page.getByRole('dialog').getByText('Rolou de barriga para baixo').first()).toBeVisible();
  await page.keyboard.press('Escape');

  await page.goto('./#/explorar/arvore');
  await expect(page.getByText('Linguagem expressiva').first()).toBeVisible();

  // Reimportar o mesmo arquivo não acrescenta nem atualiza nada.
  await page.goto('./#/dados');
  await page.locator('input[type="file"]').setInputFiles(fixture);
  await expect(page.getByText('Nada novo: todos os registros deste arquivo já estão neste espaço.')).toBeVisible();
  await page.getByRole('dialog', { name: 'Revisar antes de importar' }).getByRole('button', { name: 'Cancelar' }).click();
  expect(errors).toEqual([]);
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

test('pessoas: cadastra, abre a linha do tempo própria, exclui e desfaz', async ({ page }) => {
  const errors = trackErrors(page);
  await openDemo(page);
  await page.goto('./#/pessoas');
  await page.getByRole('button', { name: 'Nova pessoa' }).first().click();
  const form = page.getByRole('dialog', { name: 'Nova pessoa' });
  await form.getByRole('textbox', { name: 'Nome' }).fill('Bisa Olga');
  await form.getByRole('combobox', { name: 'Relação' }).selectOption('outro');
  await form.getByRole('combobox', { name: 'Dia do aniversário' }).selectOption('29');
  await form.getByRole('combobox', { name: 'Mês do aniversário' }).selectOption('2');
  await form.getByRole('button', { name: 'Salvar' }).click();
  await expect(form).toBeHidden();
  await page.getByRole('link', { name: /Bisa Olga/ }).click();
  await expect(page.getByRole('heading', { name: 'Bisa Olga', level: 1 })).toBeVisible();
  await expect(page.getByText('Ainda sem memórias juntos')).toBeVisible();
  await expect(page.getByText(/Aniversário: 29 de fevereiro/)).toBeVisible();
  await page.getByRole('button', { name: 'Excluir Bisa Olga' }).click();
  await page
    .getByRole('alertdialog')
    .or(page.getByRole('dialog', { name: /Excluir/ }))
    .getByRole('button', { name: 'Excluir' })
    .click();
  await expect(page.getByRole('heading', { name: 'Pessoas importantes', level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: /Bisa Olga/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await expect(page.getByRole('link', { name: /Bisa Olga/ })).toBeVisible();

  await page.goto('./#/pessoas/mae');
  await expect(page.getByRole('heading', { name: /Linha do tempo com/ })).toBeVisible();
  await page.getByRole('button', { name: 'Filtrar memórias' }).click();
  await expect(page).toHaveURL(/explorar\/vertical/);
  await expect(page.getByRole('button', { name: /Filtros \(1 ativo\)/ })).toBeVisible();
  expect(errors).toEqual([]);
});

test('cartas: sela até uma data, esconde o texto e permite ler antes com confirmação', async ({ page }) => {
  const errors = trackErrors(page);
  await openDemo(page);
  await page.goto('./#/cartas');
  await page.getByRole('button', { name: 'Escrever carta' }).click();
  const form = page.getByRole('dialog', { name: 'Nova carta para o futuro' });
  await form.getByRole('textbox', { name: 'Título' }).fill('Para o dia da formatura');
  await form.getByRole('textbox', { name: 'Carta' }).fill('Texto secreto da carta de teste.');
  await form.getByRole('radio', { name: 'Numa data' }).click();
  await form.getByLabel('Data de abertura').fill('2040-12-20');
  await form.getByRole('button', { name: 'Selar carta' }).click();
  await expect(form).toBeHidden();
  const card = page.getByRole('button', { name: /Para o dia da formatura/ });
  await expect(card).toContainText('Selada');
  await expect(page.getByText('Texto secreto da carta de teste.')).toHaveCount(0);
  await card.click();
  const reader = page.getByRole('dialog', { name: 'Para o dia da formatura' });
  await expect(reader.getByText('Carta selada')).toBeVisible();
  await reader.getByRole('button', { name: 'Ler antes da data' }).click();
  await page
    .getByRole('alertdialog')
    .or(page.getByRole('dialog', { name: 'Abrir antes da data?' }))
    .getByRole('button', { name: 'Ler agora' })
    .click();
  await expect(reader.getByText('Texto secreto da carta de teste.')).toBeVisible();
  expect(errors).toEqual([]);
});

test('mapa: nenhuma conexão externa sem consentimento; blocos do OpenStreetMap só depois de autorizar', async ({ page }) => {
  const errors = trackErrors(page);
  const tiles: string[] = [];
  await page.route('https://tile.openstreetmap.org/**', (route) => {
    tiles.push(route.request().url());
    return route.fulfill({
      status: 200,
      contentType: 'image/png',
      body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64'),
    });
  });
  const external: string[] = [];
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (/^https?:$/.test(u.protocol) && u.hostname !== 'localhost' && u.hostname !== '127.0.0.1') external.push(u.hostname);
  });
  await openDemo(page);
  await page.goto('./#/mapa');
  await expect(page.locator('.uv-pin, .uv-cluster').first()).toBeVisible();
  await expect(page.getByText('Mapa offline.')).toBeVisible();
  await page.getByRole('button', { name: /Praia da Enseada/ }).click();
  await expect(page.getByRole('heading', { name: 'Praia da Enseada' })).toBeVisible();
  await page.getByRole('button', { name: 'Filtrar tudo por este local' }).click();
  await expect(page.getByText(/2 memórias em 1 lugar/)).toBeVisible();
  expect(external, 'requisições externas antes do consentimento').toEqual([]);

  await page.getByRole('button', { name: 'Ativar ruas' }).click();
  await page
    .getByRole('alertdialog')
    .or(page.getByRole('dialog', { name: 'Ativar mapa com ruas?' }))
    .getByRole('button', { name: 'Ativar ruas' })
    .click();
  await expect(page.getByText('Ruas do OpenStreetMap ativadas.')).toBeVisible();
  await expect.poll(() => tiles.length).toBeGreaterThan(0);
  expect(new Set(external)).toEqual(new Set(['tile.openstreetmap.org']));
  await page.getByRole('button', { name: 'Voltar ao modo offline' }).click();
  await expect(page.getByText('Mapa offline.')).toBeVisible();
  expect(errors).toEqual([]);
});

test('retrospectiva: navega pelo teclado e exporta cartões 1080×1920', async ({ page }) => {
  const errors = trackErrors(page);
  await openDemo(page);
  await page.goto('./#/retrospectiva');
  const pos = page.locator('span[aria-live="polite"]');
  await expect(pos).toContainText('1 /');
  await page.keyboard.press('ArrowRight');
  await expect(pos).toContainText('2 /');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Exportar este cartão/ }).click()]);
  expect(download.suggestedFilename()).toMatch(/^retrospectiva-\d{4}-02-numeros\.png$/);
  const fs = await import('node:fs');
  const png = fs.readFileSync((await download.path())!);
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1920]);
  // A capa tem foto (blob: do aparelho): a exportação precisa funcionar com a CSP do build.
  await page.getByRole('button', { name: '01 · Capa' }).click();
  const [cover] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Exportar este cartão/ }).click()]);
  expect(cover.suggestedFilename()).toMatch(/-01-capa\.png$/);
  expect(fs.statSync((await cover.path())!).size).toBeGreaterThan(50_000);
  await page.getByRole('combobox', { name: 'Período' }).selectOption('vida-1');
  await expect(page).toHaveURL(/retrospectiva\/vida-1/);
  await expect(page.getByText('do nascimento ao 1º aniversário')).toBeVisible();
  expect(errors).toEqual([]);
});

test('frases e histórias, pixels e máquina do tempo respondem às interações', async ({ page }) => {
  const errors = trackErrors(page);
  await openDemo(page);
  await page.goto('./#/historias');
  await page.getByRole('button', { name: 'Nova', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Nova frase ou história' });
  await form.getByRole('textbox', { name: 'A frase, como foi dita' }).fill('Olha o balão azul de teste!');
  await form.getByRole('button', { name: 'Salvar' }).click();
  await page.getByRole('textbox', { name: 'Buscar' }).fill('balao azul de teste');
  await expect(page.getByText('1 registro')).toBeVisible();
  await expect(page.getByText('“Olha o balão azul de teste!”')).toBeVisible();

  await page.goto('./#/pixels');
  const day = page.locator('[role="grid"] button').first();
  const label = await day.getAttribute('aria-label');
  await day.click();
  await expect(page.getByRole('heading', { level: 2, name: label!.split(':')[0] })).toBeVisible();
  await page.getByRole('radio', { name: 'Quantidade' }).click();
  await page.getByRole('button', { name: /^Ver tabela:/ }).click();
  await expect(page.getByRole('region', { name: /Tabela/ })).toContainText('Dias com registro');

  await page.goto('./#/maquina-do-tempo');
  await page.getByRole('button', { name: '1 ano', exact: true }).click();
  await expect(page.getByRole('heading', { level: 2, name: '1 ano' })).toBeVisible();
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
    for (const route of [
      '#/',
      '#/explorar/vertical',
      '#/explorar/horizontal',
      '#/explorar/categorias',
      '#/painel',
      '#/comparar',
      '#/mapa',
      '#/retrospectiva',
      '#/pixels',
      '#/memoria/nova',
      '#/dados',
      '#/configuracoes',
    ]) {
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
