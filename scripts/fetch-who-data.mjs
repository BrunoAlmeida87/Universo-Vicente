#!/usr/bin/env node
/**
 * Gera src/data/who/who-growth-standards.json a partir das tabelas LMS oficiais
 * dos Padrões de Crescimento Infantil da OMS (0 a 5 anos), publicadas pela
 * própria OMS no repositório WorldHealthOrganization/anthro.
 *
 * Uso:
 *   npm run who:fetch                     # baixa do GitHub (commit fixo abaixo)
 *   npm run who:fetch -- --from <pasta>   # usa uma cópia local de data-raw/growthstandards
 *
 * Os valores não são alterados: o arquivo apenas reorganiza as colunas L, M e S
 * por indicador, sexo e idade em dias (0–1826). Se o arquivo gerado for removido,
 * o app desativa as curvas e mostra um aviso.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = 'WorldHealthOrganization/anthro';
const COMMIT = 'b776d8a12b1c97369c748b561159fd2ec4f4db58';
const BASE = `https://raw.githubusercontent.com/${REPO}/${COMMIT}/data-raw/growthstandards`;
/** 5 anos = 1826 dias: última idade das tabelas oficiais. */
const MAX_DAY = 1826;

/** Indicador → arquivo de origem. */
const FILES = {
  wfa: 'weianthro.txt', // peso por idade
  lhfa: 'lenanthro.txt', // comprimento (0–730 d, deitado) / altura (731+ d, em pé) por idade
  hcfa: 'hcanthro.txt', // perímetro cefálico por idade
  bfa: 'bmianthro.txt', // IMC por idade
};

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'src/data/who/who-growth-standards.json');
const fromIdx = process.argv.indexOf('--from');
const fromDir = fromIdx > 0 ? resolve(process.argv[fromIdx + 1]) : null;

async function load(file) {
  if (fromDir) return readFile(join(fromDir, file), 'utf8');
  const res = await fetch(`${BASE}/${file}`);
  if (!res.ok) throw new Error(`Falha ao baixar ${file}: HTTP ${res.status}`);
  return res.text();
}

function parse(text, file) {
  const [header, ...lines] = text.trim().split(/\r?\n/);
  const cols = header.split('\t').map((c) => c.trim());
  const idx = (name) => {
    const i = cols.indexOf(name);
    if (i < 0) throw new Error(`${file}: coluna "${name}" ausente`);
    return i;
  };
  const [iSex, iAge, iL, iM, iS] = ['sex', 'age', 'l', 'm', 's'].map(idx);
  const bySex = { male: { l: [], m: [], s: [] }, female: { l: [], m: [], s: [] } };
  for (const line of lines) {
    const c = line.split('\t');
    const sex = Number(c[iSex]) === 1 ? 'male' : Number(c[iSex]) === 2 ? 'female' : null;
    const age = Number(c[iAge]);
    if (!sex || !Number.isInteger(age) || age < 0 || age > MAX_DAY) throw new Error(`${file}: linha inválida "${line}"`);
    const t = bySex[sex];
    if (t.l.length !== age) throw new Error(`${file}: idades fora de ordem (esperado ${t.l.length}, obtido ${age})`);
    t.l.push(Number(c[iL]));
    t.m.push(Number(c[iM]));
    t.s.push(Number(c[iS]));
  }
  for (const [sex, t] of Object.entries(bySex)) {
    if (t.l.length !== MAX_DAY + 1) throw new Error(`${file}: ${sex} tem ${t.l.length} idades (esperado ${MAX_DAY + 1})`);
    if ([...t.l, ...t.m, ...t.s].some((v) => !Number.isFinite(v))) throw new Error(`${file}: valor não numérico`);
  }
  return bySex;
}

const indicators = {};
for (const [key, file] of Object.entries(FILES)) indicators[key] = parse(await load(file), file);

const data = {
  source: 'WHO Child Growth Standards (OMS, 2006) — tabelas LMS diárias, 0 a 5 anos',
  url: `https://github.com/${REPO}/tree/${COMMIT}/data-raw/growthstandards`,
  reference: 'https://www.who.int/tools/child-growth-standards',
  license: 'Tabelas distribuídas pela OMS no pacote anthro (GPL-3). © World Health Organization.',
  commit: COMMIT,
  maxAgeDays: MAX_DAY,
  lengthHeightSwitchDay: 731,
  indicators,
};
await mkdir(dirname(out), { recursive: true });
await writeFile(out, JSON.stringify(data) + '\n');
console.log(`✓ ${out.replace(root + '/', '')} gerado (${Object.keys(indicators).join(', ')}; ${MAX_DAY + 1} idades por sexo).`);
