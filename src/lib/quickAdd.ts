import type { Category, DatePrecision, Person, SourceType } from '@/domain/schema';
import { addDays, addMonths, daysInMonth, isValidISODate, parseISODate, toISODate, MONTHS_PT } from './dates';
import { normalizeText } from './text';

/**
 * Registro rápido: converte uma frase livre em um RASCUNHO estruturado
 * usando apenas regras locais (sem inteligência artificial externa).
 * Todas as sugestões são exibidas para revisão antes de salvar.
 */

export interface QuickDraft {
  date: string | null;
  datePrecision: DatePrecision;
  title: string;
  shortDescription: string;
  description: string;
  originalReport: string;
  categories: string[];
  people: string[];
  tags: string[];
  isFirstTime: boolean;
  importance: number;
  achievementPhrase: string | null;
  sourceType: SourceType;
  source: string;
}

export interface QuickParseResult {
  draft: QuickDraft;
  hints: string[];
}

const CATEGORY_KEYWORDS: Record<string, string[]> = {
  'motricidade-ampla': [
    'andou',
    'andar',
    'passos',
    'passo',
    'engatinh',
    'sentou',
    'sentar',
    'rolou',
    'rolar',
    'pulou',
    'pular',
    'correu',
    'correr',
    'subiu',
    'subir',
    'escada',
    'degrau',
    'escorreg',
    'equilibr',
    'chutou',
    'chutar',
    'ficou em pe',
    'levantou',
  ],
  'motricidade-fina': ['pinca', 'encaix', 'rabisc', 'desenh', 'empilh', 'segurou', 'giz', 'massinha', 'abriu a tampa', 'virou a pagina', 'botao'],
  'linguagem-expressiva': ['falou', 'disse', 'palavra', 'balbuci', 'frase', 'chamou de', 'pronunci', 'conversou', 'cantarol'],
  'linguagem-receptiva': ['entendeu', 'compreend', 'obedeceu', 'atendeu', 'quando pedi', 'quando pedimos', 'reconheceu o nome', 'mostrou o', 'mostrou a'],
  cognicao: ['descobriu', 'percebeu', 'resolveu', 'procurou', 'escondid', 'contou', 'cores', 'formas', 'quebra-cabeca', 'faz de conta', 'lembrou'],
  imitacao: ['imitou', 'imita', 'repetiu', 'copiou', 'igual ao', 'igual a'],
  'comunicacao-gestual': ['tchau', 'apontou', 'aponta', 'mandou beijo', 'beijo', 'com o dedo', 'com a cabeca', 'balancou a cabeca', 'gesto', 'acenou', 'bateu palmas'],
  socioemocional: ['abracou', 'abraco', 'sorriu', 'riu', 'gargalh', 'carinho', 'chorou', 'ciume', 'amigo', 'brincou com', 'beijou', 'saudade'],
  autonomia: ['sozinho', 'sozinha', 'sem ajuda', 'tirou', 'vestiu', 'guardou', 'ajudou', 'escolheu'],
  musicalidade: ['musica', 'cantou', 'cantar', 'dancou', 'danca', 'ritmo', 'palmas', 'tambor', 'cancao'],
  alimentacao: ['comeu', 'provou', 'papinha', 'fruta', 'suco', 'leite', 'mamou', 'mamada', 'laranja', 'banana', 'almoco', 'jantar', 'comida', 'mamadeira', 'copo', 'colher'],
  saude: ['vacina', 'febre', 'medico', 'pediatra', 'consulta', 'dente', 'remedio', 'doente', 'gripe', 'tosse'],
  crescimento: ['pesou', 'mediu', 'cresceu', 'peso', 'altura', 'centimetro', 'quilo', 'roupa nova', 'ficou pequena'],
  experiencias: [
    'viagem',
    'viajou',
    'praia',
    'parque',
    'zoologico',
    'passeio',
    'passear',
    'visitou',
    'conheceu',
    'piscina',
    'festa',
    'aniversario',
    'parquinho',
    'shopping',
    'sitio',
  ],
  'memorias-afetivas': ['familia', 'emocion', 'especial', 'inesquec', 'lembranca'],
};

const TAG_WORDS = [
  'suco',
  'laranja',
  'banana',
  'maçã',
  'água',
  'leite',
  'parque',
  'parquinho',
  'praia',
  'escada',
  'escorregador',
  'bola',
  'cachorro',
  'gato',
  'livro',
  'música',
  'banho',
  'piscina',
  'aniversário',
  'escola',
  'tchau',
  'beijo',
  'não',
  'dente',
  'carro',
  'avião',
  'chuva',
  'lua',
  'estrela',
  'balanço',
  'areia',
  'mar',
  'festa',
  'bolo',
  'sapato',
  'chapéu',
  'urso',
  'boneca',
  'tambor',
  'palmas',
  'dedo',
  'colher',
  'copo',
];

const FIRST_TIME_PATTERNS = ['primeira vez', 'pela primeira', 'primeiro ', 'primeira ', 'aprendeu', 'comecou a', 'conseguiu', 'estreou', 'nunca tinha'];

const RELATION_WORDS: Record<string, string[]> = {
  mae: ['mae', 'mamae', 'mamãe', 'mãe'],
  pai: ['pai', 'papai'],
  'avo-materna': ['vovo', 'vó', 'avó'],
  'avo-paterna': ['vovo', 'vó', 'avó'],
  'avo-materno': ['vovô', 'avô'],
  'avo-paterno': ['vovô', 'avô'],
  tio: ['tia', 'tio'],
  primo: ['primo', 'prima'],
  escola: ['professora', 'professor', 'escola', 'creche'],
};

function wordBoundaryIncludes(haystack: string, needle: string): boolean {
  if (!needle) return false;
  const re = new RegExp(`(^|[^a-z0-9])${needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`);
  return re.test(haystack);
}

function detectDate(text: string, today: string): { date: string | null; precision: DatePrecision; hint: string | null; consumed: RegExp[] } {
  const n = normalizeText(text);
  const consumed: RegExp[] = [];
  const explicit = /(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?/.exec(text);
  if (explicit) {
    const t = parseISODate(today);
    let y = explicit[3] ? Number(explicit[3]) : t.y;
    if (y < 100) y += 2000;
    const iso = toISODate({ y, m: Number(explicit[2]), d: Number(explicit[1]) });
    if (isValidISODate(iso)) {
      const date = !explicit[3] && iso > today ? toISODate({ y: y - 1, m: Number(explicit[2]), d: Number(explicit[1]) }) : iso;
      consumed.push(/\b(no dia |em |dia )?\d{1,2}[/.-]\d{1,2}([/.-]\d{2,4})?\b/i);
      return { date, precision: 'exact', hint: `Data informada: ${explicit[0]}`, consumed };
    }
  }
  const rules: Array<[RegExp, number, string]> = [
    [/\banteontem\b/, -2, 'anteontem'],
    [/\bontem\b/, -1, 'ontem'],
    [/\bhoje\b/, 0, 'hoje'],
  ];
  for (const [re, delta, label] of rules) {
    if (re.test(n)) {
      consumed.push(new RegExp(`\\b${label === 'hoje' ? 'hoje' : label}\\b[,]?`, 'i'));
      return { date: addDays(today, delta), precision: 'exact', hint: `“${label}” → data calculada automaticamente`, consumed };
    }
  }
  const ago = /\bha (\d{1,3}) (dias?|semanas?|mes(?:es)?)\b/.exec(n);
  if (ago) {
    const qty = Number(ago[1]);
    const unit = ago[2];
    const date = unit.startsWith('dia') ? addDays(today, -qty) : unit.startsWith('semana') ? addDays(today, -7 * qty) : addMonths(today, -qty);
    consumed.push(/\bh[áa] \d{1,3} (dias?|semanas?|m[eê]s(es)?)\b/i);
    return { date, precision: unit.startsWith('dia') ? 'exact' : 'approximate', hint: `“${ago[0]}” → data aproximada`, consumed };
  }
  if (/\bsemana passada\b/.test(n)) {
    consumed.push(/\bna semana passada\b|\bsemana passada\b/i);
    return { date: addDays(today, -7), precision: 'approximate', hint: '“semana passada” → data aproximada', consumed };
  }
  if (/\bmes passado\b/.test(n)) {
    consumed.push(/\b(no )?m[eê]s passado\b/i);
    const prev = parseISODate(addMonths(toISODate({ ...parseISODate(today), d: 1 }), -1));
    return { date: toISODate({ y: prev.y, m: prev.m, d: 1 }), precision: 'month', hint: '“mês passado” → somente o mês', consumed };
  }
  if (/\bano passado\b/.test(n)) {
    consumed.push(/\b(no )?ano passado\b/i);
    return { date: toISODate({ y: parseISODate(today).y - 1, m: 1, d: 1 }), precision: 'year', hint: '“ano passado” → somente o ano', consumed };
  }
  const day = /\b(?:no )?dia (\d{1,2})\b/.exec(n);
  if (day) {
    const t = parseISODate(today);
    const d = Number(day[1]);
    let candidate = d <= daysInMonth(t.y, t.m) ? toISODate({ y: t.y, m: t.m, d }) : null;
    if (!candidate || candidate > today) {
      const prev = parseISODate(addMonths(toISODate({ y: t.y, m: t.m, d: 1 }), -1));
      candidate = toISODate({ y: prev.y, m: prev.m, d: Math.min(d, daysInMonth(prev.y, prev.m)) });
    }
    consumed.push(/\b(no )?dia \d{1,2}\b/i);
    return { date: candidate, precision: 'exact', hint: `“${day[0]}” → ${candidate}`, consumed };
  }
  const monthIdx = MONTHS_PT.findIndex((m) => new RegExp(`\\bem ${normalizeText(m)}\\b`).test(n));
  if (monthIdx >= 0) {
    const t = parseISODate(today);
    const y = monthIdx + 1 > t.m ? t.y - 1 : t.y;
    consumed.push(new RegExp(`\\bem ${MONTHS_PT[monthIdx]}\\b`, 'i'));
    return { date: toISODate({ y, m: monthIdx + 1, d: 1 }), precision: 'month', hint: `“em ${MONTHS_PT[monthIdx]}” → somente o mês`, consumed };
  }
  return { date: today, precision: 'approximate', hint: 'Nenhuma data encontrada — sugerimos hoje como data aproximada.', consumed };
}

function capitalizeFirst(s: string) {
  return s ? s.charAt(0).toLocaleUpperCase('pt-BR') + s.slice(1) : s;
}

export function parseQuickEntry(input: string, ctx: { today: string; childName: string; people: Person[]; categories: Category[] }): QuickParseResult {
  const original = input.trim();
  const hints: string[] = [];
  const n = normalizeText(original);
  const { date, precision, hint, consumed } = detectDate(original, ctx.today);
  if (hint) hints.push(hint);

  // Categorias por palavras-chave
  const scores = new Map<string, number>();
  for (const [cat, words] of Object.entries(CATEGORY_KEYWORDS)) {
    if (!ctx.categories.some((c) => c.id === cat)) continue;
    for (const w of words) if (n.includes(w)) scores.set(cat, (scores.get(cat) ?? 0) + (w.length > 6 ? 2 : 1));
  }
  for (const c of ctx.categories) {
    if (CATEGORY_KEYWORDS[c.id]) continue;
    if (n.includes(normalizeText(c.label))) scores.set(c.id, (scores.get(c.id) ?? 0) + 2);
  }
  const categories = [...scores.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([id]) => id);
  if (!categories.length) categories.push(ctx.categories.find((c) => c.id === 'memorias-afetivas')?.id ?? ctx.categories[0]?.id ?? 'memorias-afetivas');
  hints.push(`Categorias sugeridas por palavras-chave: ${categories.map((id) => ctx.categories.find((c) => c.id === id)?.label ?? id).join(', ')}`);

  // Pessoas
  const people = new Set<string>();
  for (const p of ctx.people) {
    if (p.deletedAt) continue;
    const names = [p.name, p.nickname ?? ''].map(normalizeText).filter((s) => s.length >= 2);
    if (names.some((nm) => wordBoundaryIncludes(n, nm))) people.add(p.id);
  }
  for (const [relation, words] of Object.entries(RELATION_WORDS)) {
    if (words.some((w) => wordBoundaryIncludes(n, normalizeText(w)))) {
      const match = ctx.people.filter((p) => !p.deletedAt && p.relation === relation);
      if (match.length === 1) people.add(match[0].id);
    }
  }
  if (people.size) hints.push(`Pessoas reconhecidas: ${[...people].map((id) => ctx.people.find((p) => p.id === id)?.name ?? id).join(', ')}`);

  // Primeira vez
  const isFirstTime = FIRST_TIME_PATTERNS.some((p) => n.includes(p));
  if (isFirstTime) hints.push('Parece uma primeira vez (palavras como “aprendeu” ou “primeira vez”).');

  // Tags
  const tags = TAG_WORDS.filter((w) => wordBoundaryIncludes(n, normalizeText(w))).slice(0, 6);

  // Título: retira marcadores de tempo e o nome da criança; usa a oração principal.
  let core = original;
  for (const re of consumed) core = core.replace(re, ' ');
  const childNorm = normalizeText(ctx.childName);
  core = core.replace(/^\s*[,;:-]?\s*/, '');
  const nameRe = new RegExp(`^\\s*(o |a )?${ctx.childName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b[,]?\\s*`, 'i');
  core = core.replace(nameRe, '');
  if (childNorm && normalizeText(core).startsWith(childNorm)) core = core.slice(ctx.childName.length);
  const mainClause = core.split(/\s+(?:quando|enquanto|porque|depois que|logo depois|assim que|na hora em que)\s+|[.;!?]|,\s(?=e |mas )/i)[0]?.trim() ?? core.trim();
  const phrase = mainClause
    .replace(/\s+/g, ' ')
    .replace(/[,.;:!?]+$/, '')
    .trim();
  const title = capitalizeFirst(phrase.length > 80 ? `${phrase.slice(0, 77).trimEnd()}…` : phrase) || 'Nova memória';
  const shortDescription = original.split(/(?<=[.!?])\s/)[0]?.trim() ?? original;

  // Origem: primeira pessoa → observação direta
  const firstPerson = /\b(ofereci|vi|eu|falei|pedi|mostrei|dei|coloquei|chamei|levei|fiz|perguntei|estava com|cantei)\b/.test(n);
  const reported = /\b(contou|disse que|me contaram|falou que|avisou|mandou mensagem)\b/.test(n);
  const sourceType: SourceType = /\b(escola|professora|creche)\b/.test(n) && reported ? 'relato-escola' : reported ? 'relato-familiar' : 'observacao-direta';
  if (firstPerson) hints.push('Escrito em primeira pessoa → origem sugerida: observação direta.');

  return {
    draft: {
      date,
      datePrecision: precision,
      title,
      shortDescription,
      description: original,
      originalReport: original,
      categories,
      people: [...people],
      tags,
      isFirstTime,
      importance: isFirstTime ? 4 : 3,
      achievementPhrase: isFirstTime && phrase ? phrase.charAt(0).toLocaleLowerCase('pt-BR') + phrase.slice(1) : null,
      sourceType,
      source: 'Registro rápido',
    },
    hints,
  };
}
