/**
 * CSV de acontecimentos: exportação e importação (RFC 4180, separador vírgula
 * ou ponto e vírgula, com BOM para abrir corretamente no Excel).
 *
 * Listas (categorias, pessoas, etiquetas…) usam "|" como separador interno.
 * Categorias e pessoas podem ser informadas pelo identificador ou pelo nome.
 */
import { eventSchema, DATE_PRECISIONS, SOURCE_TYPES, type Category, type DatePrecision, type MemoryEvent, type Person, type SourceType } from '@/domain/schema';
import { isValidISODate, parseFlexibleDate } from '@/lib/dates';
import { normalizeText, slugify } from '@/lib/text';
import { newEventId } from '@/lib/ids';

export const CSV_COLUMNS = [
  'id',
  'date',
  'datePrecision',
  'dateEnd',
  'title',
  'shortDescription',
  'description',
  'categories',
  'primaryCategory',
  'subcategories',
  'tags',
  'people',
  'location',
  'latitude',
  'longitude',
  'importance',
  'isFirstTime',
  'isFavorite',
  'achievementPhrase',
  'parentNotes',
  'developmentNotes',
  'originalReport',
  'source',
  'sourceType',
] as const;

/** Rótulos em português aceitos como cabeçalho alternativo. */
const HEADER_ALIASES: Record<string, (typeof CSV_COLUMNS)[number]> = {
  data: 'date',
  precisao: 'datePrecision',
  'precisao da data': 'datePrecision',
  'data final': 'dateEnd',
  titulo: 'title',
  resumo: 'shortDescription',
  descricao: 'description',
  categorias: 'categories',
  'categoria principal': 'primaryCategory',
  subcategorias: 'subcategories',
  etiquetas: 'tags',
  tags: 'tags',
  pessoas: 'people',
  local: 'location',
  latitude: 'latitude',
  longitude: 'longitude',
  importancia: 'importance',
  'primeira vez': 'isFirstTime',
  favorito: 'isFavorite',
  'frase da conquista': 'achievementPhrase',
  'palavras dos pais': 'parentNotes',
  interpretacao: 'developmentNotes',
  'relato original': 'originalReport',
  origem: 'source',
  'tipo de origem': 'sourceType',
};

const LIST_SEP = '|';

/** Precisão da data em português, como costuma ser escrita numa planilha. */
const PRECISION_ALIASES: Record<string, DatePrecision> = {
  exata: 'exact',
  exato: 'exact',
  dia: 'exact',
  'dia exato': 'exact',
  aproximada: 'approximate',
  aproximado: 'approximate',
  'por volta de': 'approximate',
  mes: 'month',
  'so o mes': 'month',
  ano: 'year',
  'so o ano': 'year',
  intervalo: 'range',
  periodo: 'range',
  desconhecida: 'unknown',
  desconhecido: 'unknown',
  'sem data': 'unknown',
};

const SOURCE_ALIASES: Record<string, SourceType> = {
  observacao: 'observacao-direta',
  'relato-da-familia': 'relato-familiar',
  'relato-da-escola': 'relato-escola',
  escola: 'relato-escola',
  'registro-de-saude': 'registro-saude',
  saude: 'registro-saude',
  'foto-ou-video': 'foto-video',
  foto: 'foto-video',
  video: 'foto-video',
};

function parsePrecision(raw: string): DatePrecision | null {
  if ((DATE_PRECISIONS as readonly string[]).includes(raw)) return raw as DatePrecision;
  return (
    PRECISION_ALIASES[
      normalizeText(raw)
        .replace(/[^a-z ]/g, '')
        .trim()
    ] ?? null
  );
}

function parseSourceType(raw: string): SourceType | null {
  if (!raw.trim()) return null;
  if ((SOURCE_TYPES as readonly string[]).includes(raw)) return raw as SourceType;
  const slug = slugify(raw);
  if ((SOURCE_TYPES as readonly string[]).includes(slug)) return slug as SourceType;
  return SOURCE_ALIASES[slug] ?? 'outro';
}

/** "2025-06", "06/2025" → mês; "2025" → ano. Guarda o 1º dia, como o formulário. */
function parsePartialDate(value: string): { date: string; precision: DatePrecision } | null {
  const v = value.trim();
  const isoMonth = /^(\d{4})-(\d{1,2})$/.exec(v);
  const brMonth = /^(\d{1,2})[/.-](\d{4})$/.exec(v);
  if (isoMonth || brMonth) {
    const y = Number(isoMonth ? isoMonth[1] : brMonth![2]);
    const m = Number(isoMonth ? isoMonth[2] : brMonth![1]);
    if (m < 1 || m > 12 || y < 1900 || y > 2200) return null;
    return { date: `${y}-${String(m).padStart(2, '0')}-01`, precision: 'month' };
  }
  if (/^\d{4}$/.test(v) && Number(v) >= 1900 && Number(v) <= 2200) return { date: `${v}-01-01`, precision: 'year' };
  return null;
}

function escapeCell(value: unknown): string {
  const s = value === null || value === undefined ? '' : String(value);
  // Proteção contra fórmulas ao abrir em planilhas (CSV injection).
  const safe = /^[=+\-@\t\r]/.test(s) && !/^-?\d/.test(s) ? `'${s}` : s;
  return /[",;\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function eventsToCSV(events: MemoryEvent[]): string {
  const lines = [CSV_COLUMNS.join(',')];
  for (const e of events) {
    const row: Record<(typeof CSV_COLUMNS)[number], unknown> = {
      id: e.id,
      date: e.date,
      datePrecision: e.datePrecision,
      dateEnd: e.dateEnd,
      title: e.title,
      shortDescription: e.shortDescription,
      description: e.description,
      categories: e.categories.join(LIST_SEP),
      primaryCategory: e.primaryCategory,
      subcategories: e.subcategories.join(LIST_SEP),
      tags: e.tags.join(LIST_SEP),
      people: e.people.join(LIST_SEP),
      location: e.location?.name,
      latitude: e.location?.latitude,
      longitude: e.location?.longitude,
      // null = não informado: a célula fica vazia (e volta como null ao importar).
      importance: e.importance ?? '',
      isFirstTime: e.isFirstTime === null ? '' : e.isFirstTime ? 'sim' : 'não',
      isFavorite: e.isFavorite ? 'sim' : 'não',
      achievementPhrase: e.achievementPhrase,
      parentNotes: e.parentNotes,
      developmentNotes: e.developmentNotes,
      originalReport: e.originalReport,
      source: e.source,
      sourceType: e.sourceType ?? '',
    };
    lines.push(CSV_COLUMNS.map((c) => escapeCell(row[c])).join(','));
  }
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

/** Analisa CSV (RFC 4180). Detecta automaticamente vírgula ou ponto e vírgula. */
export function parseCSV(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, '');
  const firstLine = src.slice(0, src.indexOf('\n') >= 0 ? src.indexOf('\n') : src.length);
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"' && cell === '') quoted = true;
    else if (ch === sep) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

export interface CsvContext {
  categories: Category[];
  people: Person[];
}

export interface CsvRowError {
  line: number;
  message: string;
}

function parseBool(v: string): boolean {
  return ['sim', 's', 'true', '1', 'yes', 'x', 'verdadeiro'].includes(normalizeText(v.trim()));
}

/** Como parseBool, mas célula vazia = não informado (null). */
function parseOptionalBool(v: string): boolean | null {
  return v.trim() ? parseBool(v) : null;
}

function splitList(v: string): string[] {
  return v
    .split(/[|;]/)
    .map((x) => x.trim())
    .filter(Boolean);
}

export interface CsvImportResult {
  events: MemoryEvent[];
  errors: CsvRowError[];
  /** Nomes de pessoas e categorias que não existem e serão criados. */
  newPeople: string[];
  newCategories: string[];
  /** Campos do acontecimento que o arquivo traz como coluna (para não apagar os que ele não traz). */
  columns: string[];
}

export function csvToEvents(text: string, ctx: CsvContext): CsvImportResult {
  const rows = parseCSV(text);
  const errors: CsvRowError[] = [];
  if (!rows.length) return { events: [], errors: [{ line: 1, message: 'Arquivo vazio.' }], newPeople: [], newCategories: [], columns: [] };
  const header = rows[0].map((h) => {
    const key = h.trim();
    if ((CSV_COLUMNS as readonly string[]).includes(key)) return key as (typeof CSV_COLUMNS)[number];
    return HEADER_ALIASES[normalizeText(key)] ?? null;
  });
  if (!header.includes('title'))
    return { events: [], errors: [{ line: 1, message: 'Coluna obrigatória "title" (ou "Título") não encontrada.' }], newPeople: [], newCategories: [], columns: [] };

  const catByKey = new Map<string, string>();
  for (const c of ctx.categories) {
    catByKey.set(c.id, c.id);
    catByKey.set(normalizeText(c.label), c.id);
  }
  const personByKey = new Map<string, string>();
  for (const p of ctx.people) {
    personByKey.set(p.id, p.id);
    personByKey.set(normalizeText(p.name), p.id);
    if (p.nickname) personByKey.set(normalizeText(p.nickname), p.id);
  }
  const newPeople = new Set<string>();
  const newCategories = new Set<string>();
  const events: MemoryEvent[] = [];

  rows.slice(1).forEach((cells, i) => {
    const line = i + 2;
    const get = (col: (typeof CSV_COLUMNS)[number]) => {
      const idx = header.indexOf(col);
      return idx >= 0 ? (cells[idx] ?? '').trim().replace(/^'(?=[=+\-@])/, '') : '';
    };
    const title = get('title');
    if (!title) {
      errors.push({ line, message: 'Título vazio — linha ignorada.' });
      return;
    }
    let date: string | null = get('date') || null;
    let inferred: DatePrecision | null = null;
    if (date && !isValidISODate(date)) {
      const partial = parsePartialDate(date);
      const parsed = partial ? partial.date : parseFlexibleDate(date);
      if (parsed) {
        date = parsed;
        inferred = partial?.precision ?? null;
      } else {
        errors.push({ line, message: `Data "${date}" não reconhecida — importada como data desconhecida.` });
        date = null;
      }
    }
    const precisionRaw = get('datePrecision');
    const explicit = precisionRaw ? parsePrecision(precisionRaw) : null;
    if (precisionRaw && !explicit) errors.push({ line, message: `Precisão "${precisionRaw}" não reconhecida — usada a precisão deduzida da data.` });
    const datePrecision: DatePrecision = date ? (explicit ?? inferred ?? 'exact') : 'unknown';
    if (date && datePrecision === 'month') date = `${date.slice(0, 7)}-01`;
    if (date && datePrecision === 'year') date = `${date.slice(0, 4)}-01-01`;
    const dateEndRaw = get('dateEnd');
    const dateEnd = dateEndRaw ? (isValidISODate(dateEndRaw) ? dateEndRaw : parseFlexibleDate(dateEndRaw)) : null;

    const mapCats = (list: string[]) =>
      list.map((c) => {
        const id = catByKey.get(c) ?? catByKey.get(normalizeText(c));
        if (id) return id;
        newCategories.add(c);
        return `nova:${c}`;
      });
    const categories = mapCats(splitList(get('categories')));
    const primaryRaw = get('primaryCategory');
    const primaryCategory = primaryRaw ? mapCats([primaryRaw])[0] : (categories[0] ?? null);
    if (primaryCategory && !categories.includes(primaryCategory)) categories.unshift(primaryCategory);
    const people = splitList(get('people')).map((p) => {
      const id = personByKey.get(p) ?? personByKey.get(normalizeText(p));
      if (id) return id;
      newPeople.add(p);
      return `nova:${p}`;
    });
    const lat = get('latitude') ? Number(get('latitude').replace(',', '.')) : null;
    const lng = get('longitude') ? Number(get('longitude').replace(',', '.')) : null;
    const locationName = get('location') || null;
    const importanceRaw = get('importance');
    const importance = importanceRaw ? Math.round(Number(importanceRaw.replace(',', '.'))) : null;
    if (importanceRaw && !Number.isFinite(importance)) errors.push({ line, message: `Importância "${importanceRaw}" não reconhecida — ficou como não informada.` });
    const sourceTypeRaw = get('sourceType');

    const candidate = {
      id: get('id') || newEventId(date),
      date,
      datePrecision,
      dateEnd: datePrecision === 'range' ? dateEnd : null,
      title,
      shortDescription: get('shortDescription'),
      description: get('description'),
      categories,
      primaryCategory,
      subcategories: splitList(get('subcategories')),
      tags: splitList(get('tags')),
      people,
      location:
        locationName || (lat !== null && lng !== null) ? { name: locationName, latitude: Number.isFinite(lat) ? lat : null, longitude: Number.isFinite(lng) ? lng : null } : null,
      importance: importance !== null && Number.isFinite(importance) ? Math.min(5, Math.max(1, importance)) : null,
      isFirstTime: parseOptionalBool(get('isFirstTime')),
      isFavorite: parseBool(get('isFavorite')),
      achievementPhrase: get('achievementPhrase') || null,
      parentNotes: get('parentNotes'),
      developmentNotes: get('developmentNotes'),
      originalReport: get('originalReport'),
      source: get('source'),
      sourceType: parseSourceType(sourceTypeRaw),
    };
    const parsed = eventSchema.safeParse(candidate);
    if (!parsed.success) {
      errors.push({ line, message: parsed.error.issues.map((iss) => `${iss.path.join('.')}: ${iss.message}`).join('; ') });
      return;
    }
    events.push(parsed.data);
  });
  const columns = header.filter((h): h is (typeof CSV_COLUMNS)[number] => h !== null);
  return { events, errors, newPeople: [...newPeople], newCategories: [...newCategories], columns };
}

/** Campos de um acontecimento que o CSV representa (o resto — mídias, relações, histórico — não viaja no CSV). */
const CSV_FIELDS = [
  'date',
  'datePrecision',
  'dateEnd',
  'title',
  'shortDescription',
  'description',
  'categories',
  'primaryCategory',
  'subcategories',
  'tags',
  'people',
  'location',
  'importance',
  'isFirstTime',
  'isFavorite',
  'achievementPhrase',
  'parentNotes',
  'developmentNotes',
  'originalReport',
  'source',
  'sourceType',
] as const satisfies ReadonlyArray<keyof MemoryEvent>;

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * Para linhas de CSV cujo id já existe: aplica apenas as colunas do CSV sobre o
 * acontecimento existente, preservando mídias, relações, comentários e histórico.
 * Se nada mudou, devolve o próprio registro existente (contado como "igual").
 */
export function overlayCsvEvents(incoming: MemoryEvent[], existing: MemoryEvent[], columns?: readonly string[]): MemoryEvent[] {
  const byId = new Map(existing.map((e) => [e.id, e]));
  // Sem a lista de colunas (chamadas antigas), todas as colunas contam como presentes.
  const has = (f: (typeof CSV_FIELDS)[number]) => {
    if (!columns) return true;
    if (f === 'location') return columns.some((c) => c === 'location' || c === 'latitude' || c === 'longitude');
    if (f === 'datePrecision' || f === 'dateEnd') return columns.includes('date') || columns.includes(f);
    return columns.includes(f);
  };
  return incoming.map((row) => {
    const cur = byId.get(row.id);
    if (!cur) return row;
    const next: MemoryEvent = { ...cur };
    let changed = false;
    for (const f of CSV_FIELDS) {
      if (!has(f)) continue;
      const value =
        f === 'location' && row.location && cur.location && same(row.location, { name: cur.location.name, latitude: cur.location.latitude, longitude: cur.location.longitude })
          ? cur.location
          : row[f];
      if (!same(cur[f], value)) {
        (next as Record<string, unknown>)[f] = value;
        changed = true;
      }
    }
    return changed ? { ...next, updatedAt: new Date().toISOString() } : cur;
  });
}

/** Modelo de CSV com uma linha de exemplo fictícia. */
export function csvTemplate(): string {
  const example = eventsToCSV([
    eventSchema.parse({
      id: 'ev-exemplo-1',
      date: '2026-03-14',
      title: 'Exemplo: primeira vez no balanço',
      shortDescription: 'Riu muito no balanço da praça.',
      categories: ['experiencias', 'motricidade-ampla'],
      primaryCategory: 'experiencias',
      tags: ['praça', 'balanço'],
      importance: 4,
      isFirstTime: true,
      achievementPhrase: 'andou de balanço pela primeira vez',
      source: 'Relato do pai',
      sourceType: 'observacao-direta',
    }),
  ]);
  return example;
}
