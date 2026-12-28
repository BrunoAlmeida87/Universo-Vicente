/**
 * CSV de acontecimentos: exportação e importação (RFC 4180, separador vírgula
 * ou ponto e vírgula, com BOM para abrir corretamente no Excel).
 *
 * Listas (categorias, pessoas, etiquetas…) usam "|" como separador interno.
 * Categorias e pessoas podem ser informadas pelo identificador ou pelo nome.
 */
import { eventSchema, DATE_PRECISIONS, SOURCE_TYPES, type Category, type DatePrecision, type MemoryEvent, type Person, type SourceType } from '@/domain/schema';
import { isValidISODate, parseFlexibleDate } from '@/lib/dates';
import { normalizeText } from '@/lib/text';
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
      importance: e.importance,
      isFirstTime: e.isFirstTime ? 'sim' : 'não',
      isFavorite: e.isFavorite ? 'sim' : 'não',
      achievementPhrase: e.achievementPhrase,
      parentNotes: e.parentNotes,
      developmentNotes: e.developmentNotes,
      originalReport: e.originalReport,
      source: e.source,
      sourceType: e.sourceType,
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
}

export function csvToEvents(text: string, ctx: CsvContext): CsvImportResult {
  const rows = parseCSV(text);
  const errors: CsvRowError[] = [];
  if (!rows.length) return { events: [], errors: [{ line: 1, message: 'Arquivo vazio.' }], newPeople: [], newCategories: [] };
  const header = rows[0].map((h) => {
    const key = h.trim();
    if ((CSV_COLUMNS as readonly string[]).includes(key)) return key as (typeof CSV_COLUMNS)[number];
    return HEADER_ALIASES[normalizeText(key)] ?? null;
  });
  if (!header.includes('title'))
    return { events: [], errors: [{ line: 1, message: 'Coluna obrigatória "title" (ou "Título") não encontrada.' }], newPeople: [], newCategories: [] };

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
    if (date && !isValidISODate(date)) {
      const parsed = parseFlexibleDate(date);
      if (parsed) date = parsed;
      else {
        errors.push({ line, message: `Data "${date}" não reconhecida — importada como data desconhecida.` });
        date = null;
      }
    }
    const precisionRaw = get('datePrecision') as DatePrecision;
    const datePrecision: DatePrecision = (DATE_PRECISIONS as readonly string[]).includes(precisionRaw) ? precisionRaw : date ? 'exact' : 'unknown';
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
    const importance = Math.round(Number(get('importance') || 3));
    const sourceTypeRaw = get('sourceType') as SourceType;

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
      importance: Number.isFinite(importance) ? Math.min(5, Math.max(1, importance)) : 3,
      isFirstTime: parseBool(get('isFirstTime')),
      isFavorite: parseBool(get('isFavorite')),
      achievementPhrase: get('achievementPhrase') || null,
      parentNotes: get('parentNotes'),
      developmentNotes: get('developmentNotes'),
      originalReport: get('originalReport'),
      source: get('source'),
      sourceType: (SOURCE_TYPES as readonly string[]).includes(sourceTypeRaw) ? sourceTypeRaw : 'outro',
    };
    const parsed = eventSchema.safeParse(candidate);
    if (!parsed.success) {
      errors.push({ line, message: parsed.error.issues.map((iss) => `${iss.path.join('.')}: ${iss.message}`).join('; ') });
      return;
    }
    events.push(parsed.data);
  });
  return { events, errors, newPeople: [...newPeople], newCategories: [...newCategories] };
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
export function overlayCsvEvents(incoming: MemoryEvent[], existing: MemoryEvent[]): MemoryEvent[] {
  const byId = new Map(existing.map((e) => [e.id, e]));
  return incoming.map((row) => {
    const cur = byId.get(row.id);
    if (!cur) return row;
    const next: MemoryEvent = { ...cur };
    let changed = false;
    for (const f of CSV_FIELDS) {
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
