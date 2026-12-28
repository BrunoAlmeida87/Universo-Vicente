/**
 * Adaptação de estruturas JSON externas ao formato do aplicativo.
 *
 * Arquivos de marcos produzidos fora do aplicativo (planilhas convertidas, o
 * ChatGPT, anotações da família) costumam usar uma estrutura própria:
 *
 * - `profile: { name, birthDate }` em vez de `displayName`;
 * - `people` como mapa `{ id: "Nome" }` em vez de lista;
 * - `measurements: [{ eventId, date, weightKg, heightCm, headCircumferenceCm }]`;
 * - `vocabulary: [{ eventId, text, type }]`;
 * - `notes`, `asOf`, `locale` e `timeZone` sobre o próprio arquivo.
 *
 * Esta função converte só o que tem equivalente direto e descreve cada conversão
 * para a revisão. Nada é inferido: o que o arquivo não diz fica `null`.
 */
import { DATA_FORMAT, WORD_KINDS, type Word } from '@/domain/schema';
import { RELATION_OPTIONS } from '@/domain/labels';
import { slugify } from '@/lib/text';

export interface SourceInfo {
  /** Versão declarada pelo arquivo de origem (ex.: "1.0"), como texto. */
  sourceVersion: string | null;
  asOf: string | null;
  locale: string | null;
  timeZone: string | null;
  /** Notas do arquivo sobre ele mesmo (não são memórias). */
  notes: string[];
  /** Como a estrutura foi interpretada, em frases curtas para a revisão. */
  conversions: string[];
}

type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
const num = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v.replace(',', '.'))) ? Number(v.replace(',', '.')) : null;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const RELATION_IDS = new Set(RELATION_OPTIONS.map((r) => r.id));

/** Tipos de registro de linguagem do arquivo → tipos do dicionário. */
const WORD_KIND_ALIASES: Record<string, Word['kind']> = {
  vocalizacao: 'vocalizacao',
  vocalizacoes: 'vocalizacao',
  som: 'vocalizacao',
  balbucio: 'balbucio',
  balbucios: 'balbucio',
  imitacao: 'imitacao',
  tentativa: 'tentativa',
  'tentativa-de-palavra': 'tentativa',
  palavra: 'palavra',
  expressao: 'expressao',
  frase: 'frase',
};

/** Quando o tipo do arquivo não tem equivalente, a palavra entra como "palavra" e o tipo original vira etiqueta. */
const FALLBACK_WORD_KIND: Word['kind'] = 'palavra';

export function mapWordKind(raw: unknown): { kind: Word['kind']; original: string | null; exact: boolean } {
  const original = str(raw);
  if (!original) return { kind: FALLBACK_WORD_KIND, original: null, exact: false };
  const slug = slugify(original);
  if ((WORD_KINDS as readonly string[]).includes(slug)) return { kind: slug as Word['kind'], original, exact: true };
  const alias = WORD_KIND_ALIASES[slug];
  return alias ? { kind: alias, original, exact: true } : { kind: FALLBACK_WORD_KIND, original, exact: false };
}

/** Reconhece a estrutura de marcos (e variações) — um backup do aplicativo nunca passa por aqui. */
export function looksLikeExternalStructure(raw: unknown): raw is Obj {
  if (!isObj(raw) || raw.format === DATA_FORMAT) return false;
  return (
    isObj(raw.people) ||
    Array.isArray(raw.measurements) ||
    Array.isArray(raw.vocabulary) ||
    (isObj(raw.profile) && 'name' in raw.profile && !('displayName' in raw.profile)) ||
    Array.isArray(raw.notes) ||
    typeof raw.schemaVersion === 'string'
  );
}

export function adaptExternalStructure(raw: unknown): { data: unknown; info: SourceInfo | null } {
  if (!looksLikeExternalStructure(raw)) return { data: raw, info: null };
  const conversions: string[] = [];
  const out: Obj = { ...raw };
  const info: SourceInfo = {
    sourceVersion: raw.schemaVersion === undefined || raw.schemaVersion === null ? null : String(raw.schemaVersion),
    asOf: str(raw.asOf),
    locale: str(raw.locale),
    timeZone: str(raw.timeZone),
    notes: Array.isArray(raw.notes) ? raw.notes.map((n) => (typeof n === 'string' ? n : JSON.stringify(n))).filter((n) => n.trim()) : str(raw.notes) ? [str(raw.notes)!] : [],
    conversions,
  };
  // A versão de um formato externo não é a versão do esquema do aplicativo: o arquivo é tratado como "sem versão" e migrado.
  delete out.schemaVersion;
  for (const k of ['asOf', 'locale', 'timeZone', 'notes']) delete out[k];

  // Perfil: `name` → nome de exibição. A data de nascimento só entra se vier no arquivo.
  if (isObj(raw.profile)) {
    const p: Obj = { ...raw.profile };
    if (!('displayName' in p) && str(p.name)) {
      p.displayName = str(p.name);
      conversions.push('Perfil: “name” usado como nome de exibição.');
    }
    delete p.name;
    if (p.birthDate === '' || p.birthDate === undefined) p.birthDate = null;
    out.profile = p;
  }

  // Pessoas: mapa { id: "Nome" } → lista. A relação só é preenchida quando o próprio id é uma relação conhecida (ex.: "mae").
  const events = Array.isArray(raw.events) ? (raw.events as unknown[]) : [];
  if (isObj(raw.people)) {
    const list = Object.entries(raw.people).map(([id, value], order) => {
      const base: Obj = isObj(value) ? { ...value } : { name: typeof value === 'string' ? value : id };
      if (!str(base.name)) base.name = id;
      return { ...base, id, relation: str(base.relation) ?? (RELATION_IDS.has(id) ? id : 'outro'), order: typeof base.order === 'number' ? base.order : order };
    });
    out.people = list;
    const unknownRelation = list.filter((p) => p.relation === 'outro').length;
    conversions.push(
      `Pessoas: ${plural(list.length, 'pessoa lida', 'pessoas lidas')} do mapa de identificadores.${unknownRelation ? ` ${plural(unknownRelation, 'ficou', 'ficaram')} com parentesco “Outro”, porque o arquivo não informa — ajuste em Pessoas, se quiser.` : ''}`,
    );
  }

  const eventById = new Map<string, Obj>();
  for (const e of events) if (isObj(e) && typeof e.id === 'string') eventById.set(e.id, e);

  // Medições → crescimento, ligadas à memória de origem. Sem método, tipo ou profissional (o arquivo não informa).
  if (Array.isArray(raw.measurements)) {
    const used = new Set<string>();
    const growth = (raw.measurements as unknown[]).filter(isObj).map((m, i) => {
      const eventId = str(m.eventId);
      const date = str(m.date) ?? (eventId ? str(eventById.get(eventId)?.date) : null);
      let id = str(m.id) ?? `medida-${eventId ?? date ?? String(i + 1)}`;
      for (let n = 2; used.has(id); n++) id = `${str(m.id) ?? `medida-${eventId ?? date ?? String(i + 1)}`}-${n}`;
      used.add(id);
      return {
        ...m,
        id,
        date,
        weightKg: num(m.weightKg ?? m.peso ?? m.weight),
        lengthCm: num(m.lengthCm ?? m.heightCm ?? m.comprimentoCm ?? m.alturaCm),
        headCm: num(m.headCm ?? m.headCircumferenceCm ?? m.perimetroCefalicoCm),
        measurementMethod: m.measurementMethod ?? null,
        kind: m.kind ?? null,
        professional: m.professional ?? null,
        place: m.place ?? null,
        notes: typeof m.notes === 'string' ? m.notes : '',
        eventId,
      };
    });
    for (const k of ['heightCm', 'headCircumferenceCm', 'comprimentoCm', 'alturaCm', 'perimetroCefalicoCm', 'peso', 'weight']) for (const g of growth) delete (g as Obj)[k];
    out.growth = [...(Array.isArray(raw.growth) ? raw.growth : []), ...growth];
    delete out.measurements;
    if (growth.length)
      conversions.push(
        `Crescimento: ${plural(growth.length, 'medição lida', 'medições lidas')} (altura → comprimento, perímetro cefálico → cabeça). Método e tipo de medição ficam como não informados.`,
      );
  }

  // Vocabulário → dicionário, ligado à memória de origem. A data da memória vira "data do registro" (não é "primeira tentativa" nem "confirmação").
  if (Array.isArray(raw.vocabulary)) {
    const used = new Set<string>();
    const unmatched = new Map<string, number>();
    const words = (raw.vocabulary as unknown[]).filter(isObj).map((v, i) => {
      const text = str(v.text) ?? str(v.word) ?? '';
      const eventId = str(v.eventId);
      const ev = eventId ? eventById.get(eventId) : undefined;
      const { kind, original, exact } = mapWordKind(v.type ?? v.kind);
      if (original && !exact) unmatched.set(original, (unmatched.get(original) ?? 0) + 1);
      const baseId = str(v.id) ?? `palavra-${eventId ?? String(i + 1)}-${slugify(text) || 'sem-texto'}`;
      let id = baseId;
      for (let n = 2; used.has(id); n++) id = `${baseId}-${n}`;
      used.add(id);
      // Só datas de dia (exata ou aproximada) servem de data do registro; mês/ano não viram um dia inventado.
      const evDate = ev && (ev.datePrecision === undefined || ev.datePrecision === 'exact' || ev.datePrecision === 'approximate') ? str(ev.date) : null;
      const tags = Array.isArray(v.tags) ? (v.tags as unknown[]).filter((t): t is string => typeof t === 'string') : [];
      if (original && !exact && !tags.includes(original)) tags.push(original);
      const rest: Obj = { ...v };
      for (const k of ['text', 'type']) delete rest[k];
      return {
        ...rest,
        id,
        word: text,
        kind,
        confirmation: v.confirmation ?? null,
        firstAttemptDate: v.firstAttemptDate ?? null,
        firstConfirmedDate: v.firstConfirmedDate ?? null,
        recordedDate: v.recordedDate ?? evDate,
        eventId,
        tags,
      };
    });
    out.words = [...(Array.isArray(raw.words) ? raw.words : []), ...words];
    delete out.vocabulary;
    if (words.length) {
      conversions.push(
        `Dicionário: ${plural(words.length, 'registro de linguagem lido', 'registros de linguagem lidos')}, cada um ligado à sua memória. A data da memória aparece como “data do registro”; a certeza fica como não informada.`,
      );
      for (const [type, n] of unmatched)
        conversions.push(
          `O tipo “${type}” não existe no dicionário: ${plural(n, 'registro entra', 'registros entram')} como “Palavra”, com a etiqueta “${type}”. Ajuste o tipo no dicionário, se preferir.`,
        );
    }
  }

  const nullCounts = { importance: 0, isFirstTime: 0, sourceType: 0 };
  for (const e of events)
    if (isObj(e)) {
      if (!('importance' in e) || e.importance === null) nullCounts.importance++;
      if (!('isFirstTime' in e) || e.isFirstTime === null) nullCounts.isFirstTime++;
      if (!('sourceType' in e) || e.sourceType === null) nullCounts.sourceType++;
    }
  const pending = [
    nullCounts.importance && `importância (${nullCounts.importance})`,
    nullCounts.isFirstTime && `“primeira vez” (${nullCounts.isFirstTime})`,
    nullCounts.sourceType && `tipo de origem (${nullCounts.sourceType})`,
  ].filter(Boolean);
  if (pending.length) conversions.push(`Campos sem informação ficam como “não informado” — nada é preenchido por suposição: ${pending.join(', ')}.`);

  return { data: out, info };
}
