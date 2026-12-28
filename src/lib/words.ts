/**
 * Dicionário: ordenação, agrupamentos e séries das palavras registradas.
 * Nada aqui avalia vocabulário: são contagens do que a família anotou.
 */
import { ageAt } from './age';
import { monthKey } from './dates';
import { normalizeText } from './text';
import type { Word } from '@/domain/schema';

export const WORD_KIND_LABEL: Record<Word['kind'], string> = {
  balbucio: 'Balbucio',
  vocalizacao: 'Vocalização',
  imitacao: 'Imitação',
  tentativa: 'Tentativa',
  palavra: 'Palavra',
  expressao: 'Expressão',
  frase: 'Frase',
};

export const WORD_KIND_HINT: Record<Word['kind'], string> = {
  balbucio: 'Sílabas repetidas, como “bababa”.',
  vocalizacao: 'Sons de vogais, arrulhos, gritinhos.',
  imitacao: 'Repetiu um som ou palavra logo depois de ouvir.',
  tentativa: 'Tentou dizer uma palavra, ainda sem forma clara.',
  palavra: 'Usou a palavra com intenção e significado.',
  expressao: 'Uma expressão própria (“cabô!”, “ó lá!”).',
  frase: 'Duas ou mais palavras juntas.',
};

export type Confirmation = NonNullable<Word['confirmation']>;

export const CONFIRMATION_LABEL: Record<Confirmation, string> = {
  incerta: 'Incerta',
  provavel: 'Provável',
  confirmada: 'Confirmada',
};

/** Rótulo da certeza, inclusive quando ela não foi informada (palavras importadas). */
export function confirmationText(c: Word['confirmation']): string {
  return c ? CONFIRMATION_LABEL[c] : 'Certeza não informada';
}

/** Valor de filtro para "certeza não informada". */
export const UNSET_CONFIRMATION = 'nao-informada';

/** Grupos para gráficos (7 tipos seriam cores demais). */
export const KIND_GROUPS = [
  { id: 'sons', label: 'Sons (balbucio, vocalização)', kinds: ['balbucio', 'vocalizacao'] },
  { id: 'imitacao', label: 'Imitações e tentativas', kinds: ['imitacao', 'tentativa'] },
  { id: 'palavra', label: 'Palavras', kinds: ['palavra'] },
  { id: 'frase', label: 'Expressões e frases', kinds: ['expressao', 'frase'] },
] as const satisfies ReadonlyArray<{ id: string; label: string; kinds: ReadonlyArray<Word['kind']> }>;

export type KindGroupId = (typeof KIND_GROUPS)[number]['id'];

export function kindGroupOf(kind: Word['kind']): KindGroupId {
  return KIND_GROUPS.find((g) => (g.kinds as ReadonlyArray<string>).includes(kind))!.id;
}

/**
 * Data de referência: a primeira confirmação; se não houver, a primeira tentativa; se não houver,
 * a data em que a família registrou a palavra (ex.: a data da memória vinculada).
 */
export function wordDate(w: Word): string | null {
  return w.firstConfirmedDate ?? w.firstAttemptDate ?? w.recordedDate ?? null;
}

const collator = new Intl.Collator('pt-BR', { sensitivity: 'base', ignorePunctuation: true, numeric: true });

export function sortAlpha(words: Word[]): Word[] {
  return words.slice().sort((a, b) => collator.compare(a.word, b.word) || a.id.localeCompare(b.id));
}

export function sortChrono(words: Word[]): Word[] {
  return words.slice().sort((a, b) => {
    const da = wordDate(a);
    const db = wordDate(b);
    if (da && db) return da.localeCompare(db) || collator.compare(a.word, b.word);
    if (da) return -1;
    if (db) return 1;
    return collator.compare(a.word, b.word);
  });
}

/** Letra inicial sem acento ("água" → "A"); números e símbolos vão para "#". */
export function initialOf(word: string): string {
  const c = normalizeText(word)
    .replace(/^[^a-z0-9]+/, '')
    .charAt(0)
    .toUpperCase();
  return /[A-Z]/.test(c) ? c : '#';
}

export function groupByInitial(words: Word[]): Array<{ letter: string; words: Word[] }> {
  const map = new Map<string, Word[]>();
  for (const w of sortAlpha(words)) {
    const l = initialOf(w.word);
    map.set(l, [...(map.get(l) ?? []), w]);
  }
  return [...map.entries()].sort(([a], [b]) => (a === '#' ? 1 : b === '#' ? -1 : a.localeCompare(b))).map(([letter, list]) => ({ letter, words: list }));
}

export interface WordFilter {
  text: string;
  kinds: Word['kind'][];
  confirmations: Array<Confirmation | typeof UNSET_CONFIRMATION>;
  funnyOnly: boolean;
  audioOnly: boolean;
}

export const EMPTY_WORD_FILTER: WordFilter = { text: '', kinds: [], confirmations: [], funnyOnly: false, audioOnly: false };

export function hasAudio(w: Word): boolean {
  return w.media.some((m) => m.type === 'audio');
}

/** Busca sem acentos na palavra, pronúncia, significado, contexto e observações. */
export function filterWords(words: Word[], f: WordFilter): Word[] {
  const q = normalizeText(f.text);
  return words.filter((w) => {
    if (w.deletedAt) return false;
    if (f.kinds.length && !f.kinds.includes(w.kind)) return false;
    if (f.confirmations.length && !f.confirmations.includes(w.confirmation ?? UNSET_CONFIRMATION)) return false;
    if (f.funnyOnly && !w.isFunny) return false;
    if (f.audioOnly && !hasAudio(w)) return false;
    if (q && !normalizeText([w.word, w.pronunciation, w.meaning, w.context, w.notes, ...w.tags].join(' ')).includes(q)) return false;
    return true;
  });
}

export interface WordMonthRow {
  key: string;
  /** Mês de vida (0 = primeiro mês) quando há data de nascimento; senão, mês do calendário. */
  ageMonth: number | null;
  total: number;
  confirmed: number;
  byGroup: Record<KindGroupId, number>;
}

/**
 * Novas entradas por mês (de vida, se houver nascimento) e acumulados.
 * Entradas sem data ficam de fora e são contadas em `undated`.
 */
export function wordsByMonth(words: Word[], birthDate: string | null): { rows: Array<WordMonthRow & { cumulative: number; cumulativeConfirmed: number }>; undated: number } {
  const dated = words.filter((w) => !w.deletedAt && wordDate(w));
  const undated = words.filter((w) => !w.deletedAt).length - dated.length;
  const keyOf = (w: Word): [string, number | null] => {
    const d = wordDate(w)!;
    if (birthDate) {
      const a = ageAt(birthDate, d);
      const m = a.beforeBirth ? 0 : a.totalMonths;
      return [`m${String(m).padStart(3, '0')}`, m];
    }
    return [monthKey(d), null];
  };
  const map = new Map<string, WordMonthRow>();
  for (const w of dated) {
    const [key, ageMonth] = keyOf(w);
    const row = map.get(key) ?? { key, ageMonth, total: 0, confirmed: 0, byGroup: { sons: 0, imitacao: 0, palavra: 0, frase: 0 } };
    row.total++;
    if (w.confirmation === 'confirmada') row.confirmed++;
    row.byGroup[kindGroupOf(w.kind)]++;
    map.set(key, row);
  }
  let keys = [...map.keys()].sort();
  // Preenche meses sem registros para que o eixo seja contínuo.
  if (birthDate && keys.length) {
    const last = map.get(keys[keys.length - 1])!.ageMonth!;
    keys = Array.from({ length: last + 1 }, (_, m) => `m${String(m).padStart(3, '0')}`);
  } else if (keys.length) {
    const [y0, m0] = keys[0].split('-').map(Number);
    const [y1, m1] = keys[keys.length - 1].split('-').map(Number);
    keys = [];
    for (let y = y0, m = m0; y < y1 || (y === y1 && m <= m1); m === 12 ? ((m = 1), y++) : m++) keys.push(`${y}-${String(m).padStart(2, '0')}`);
  }
  let cum = 0;
  let cumC = 0;
  const rows = keys.map((k) => {
    const r = map.get(k) ?? { key: k, ageMonth: birthDate ? Number(k.slice(1)) : null, total: 0, confirmed: 0, byGroup: { sons: 0, imitacao: 0, palavra: 0, frase: 0 } };
    cum += r.total;
    cumC += r.confirmed;
    return { ...r, cumulative: cum, cumulativeConfirmed: cumC };
  });
  return { rows, undated };
}
