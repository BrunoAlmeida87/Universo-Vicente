/**
 * Backup, restauração e importação.
 *
 * Formatos aceitos:
 *  - .json  → arquivo de dados (formato "universo-vicente", versionado) ou lista de acontecimentos;
 *  - .csv   → acontecimentos (ver services/csv.ts);
 *  - .zip   → backup completo: universo-vicente.json + manifest.json + media/<blobId>;
 *  - .uvbackup → o mesmo ZIP, criptografado com AES-GCM (senha → PBKDF2).
 *
 * Toda importação passa por validação (Zod), migração de versão, análise de
 * duplicados e prévia antes de gravar.
 */
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import {
  COLLECTIONS,
  COLLECTION_SCHEMAS,
  DATA_FORMAT,
  SCHEMA_VERSION,
  categorySchema,
  datasetSchema,
  emptyDataset,
  personSchema,
  profileSchema,
  type CollectionName,
  type Dataset,
  type MemoryEvent,
} from '@/domain/schema';
import { migrateDataset, UnsupportedVersionError } from '@/domain/migrations';
import { CATEGORY_PALETTE } from '@/domain/categories';
import type { StorageAdapter } from '@/services/storage/types';
import { decryptFile, encryptFile, isEncryptedFile } from '@/services/crypto/crypto';
import { csvToEvents, overlayCsvEvents, type CsvContext } from '@/services/csv';
import { normalizeText, slugify } from '@/lib/text';
import { newId, nowISO } from '@/lib/ids';

export const BACKUP_DATA_FILE = 'universo-vicente.json';
export const BACKUP_MANIFEST_FILE = 'manifest.json';

export interface BackupManifest {
  format: 'universo-vicente-backup';
  version: 1;
  createdAt: string;
  appVersion: string;
  schemaVersion: number;
  isDemo: boolean;
  counts: Record<string, number>;
  media: Array<{ id: string; size: number; type: string }>;
  sha256: string;
}

export interface ParsedImport {
  kind: 'json' | 'csv' | 'zip' | 'encrypted';
  dataset: Dataset;
  blobs: Map<string, { bytes: Uint8Array; type: string }>;
  manifest: BackupManifest | null;
  /** Registros descartados por não passarem na validação. */
  rejected: Array<{ collection: string; index: number; message: string }>;
  warnings: string[];
  /** Para CSV: nomes novos que serão criados. */
  newPeople: string[];
  newCategories: string[];
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Conjunto de blobs referenciados pelos dados (mídias, miniaturas, foto principal, avatares). */
export function referencedBlobIds(dataset: Dataset): Set<string> {
  const ids = new Set<string>();
  for (const e of dataset.events) for (const m of e.media) if (m.blobId) ids.add(m.blobId);
  for (const w of dataset.words) for (const m of w.media ?? []) if (m.blobId) ids.add(m.blobId);
  for (const p of dataset.people) if (p.avatarBlobId) ids.add(p.avatarBlobId);
  if (dataset.profile?.heroBlobId) ids.add(dataset.profile.heroBlobId);
  return ids;
}

// --------------------------------------------------------------------------
// Exportação
// --------------------------------------------------------------------------

export function datasetToJSON(dataset: Dataset): string {
  return JSON.stringify({ ...dataset, format: DATA_FORMAT, schemaVersion: SCHEMA_VERSION, exportedAt: nowISO() }, null, 2);
}

/** Cria o ZIP de backup completo (dados + mídias + manifesto com checksum). */
export async function buildBackupZip(
  adapter: StorageAdapter,
  dataset: Dataset,
  onProgress?: (done: number, total: number) => void,
): Promise<{ bytes: Uint8Array; manifest: BackupManifest }> {
  const json = datasetToJSON(dataset);
  const jsonBytes = strToU8(json);
  const files: Zippable = { [BACKUP_DATA_FILE]: [jsonBytes, { level: 6 }] };
  const referenced = referencedBlobIds(dataset);
  const allIds = await adapter.listBlobIds();
  // Inclui as miniaturas correspondentes às mídias referenciadas.
  const ids = allIds.filter((id) => referenced.has(id) || referenced.has(id.replace(/__thumb$/, '')));
  const media: BackupManifest['media'] = [];
  let done = 0;
  for (const id of ids) {
    const blob = await adapter.getBlob(id);
    done++;
    onProgress?.(done, ids.length);
    if (!blob) continue;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    // Fotos e vídeos já são comprimidos: guardar sem recompressão.
    files[`media/${encodeURIComponent(id)}`] = [bytes, { level: 0 }];
    media.push({ id, size: bytes.byteLength, type: blob.type || 'application/octet-stream' });
  }
  const counts: Record<string, number> = {};
  for (const c of COLLECTIONS) counts[c] = (dataset[c] as unknown[]).length;
  const manifest: BackupManifest = {
    format: 'universo-vicente-backup',
    version: 1,
    createdAt: nowISO(),
    appVersion: typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev',
    schemaVersion: SCHEMA_VERSION,
    isDemo: dataset.isDemo,
    counts,
    media,
    sha256: await sha256Hex(jsonBytes),
  };
  files[BACKUP_MANIFEST_FILE] = [strToU8(JSON.stringify(manifest, null, 2)), { level: 6 }];
  return { bytes: zipSync(files), manifest };
}

export async function encryptBackup(zip: Uint8Array, password: string): Promise<Uint8Array> {
  return encryptFile(new Uint8Array(zip), password, 'application/zip');
}

// --------------------------------------------------------------------------
// Leitura e validação
// --------------------------------------------------------------------------

export class PasswordRequiredError extends Error {
  constructor() {
    super('Este backup é criptografado. Informe a senha usada ao criá-lo.');
    this.name = 'PasswordRequiredError';
  }
}

/** Valida um objeto bruto (já migrado) registro a registro. */
const ID_PREFIX: Partial<Record<CollectionName, string>> = { events: 'ev', words: 'palavra', growth: 'medida', letters: 'carta', stories: 'hist', people: 'p', categories: 'cat' };

/**
 * Arquivos gerados fora do aplicativo (ex.: pelo ChatGPT) costumam vir sem `id`
 * e sem `date`. Gera o identificador e registra a data como desconhecida (null) —
 * nunca inventa uma data.
 */
function normalizeLooseItem(collection: CollectionName, item: unknown): unknown {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
  const obj = { ...(item as Record<string, unknown>) };
  if (typeof obj.id !== 'string' || !obj.id.trim()) obj.id = newId(ID_PREFIX[collection] ?? collection.slice(0, 3));
  if (collection === 'events') {
    if (!('date' in obj) || obj.date === undefined || obj.date === '') obj.date = null;
    if (obj.date === null && !obj.datePrecision) obj.datePrecision = 'unknown';
  }
  return obj;
}

export function validateDataset(raw: Record<string, unknown>): { dataset: Dataset; rejected: ParsedImport['rejected'] } {
  const rejected: ParsedImport['rejected'] = [];
  const ds = emptyDataset();
  ds.isDemo = raw.isDemo === true;
  ds.exportedAt = typeof raw.exportedAt === 'string' ? raw.exportedAt : null;
  if (raw.profile) {
    const p = profileSchema.safeParse(raw.profile);
    if (p.success) ds.profile = p.data;
    else rejected.push({ collection: 'profile', index: 0, message: p.error.issues[0]?.message ?? 'perfil inválido' });
  } else ds.profile = null;
  for (const c of COLLECTIONS) {
    const list = Array.isArray(raw[c]) ? (raw[c] as unknown[]) : [];
    const out: unknown[] = [];
    list.forEach((item, index) => {
      const r = COLLECTION_SCHEMAS[c].safeParse(normalizeLooseItem(c, item));
      if (r.success) out.push(r.data);
      else rejected.push({ collection: c, index, message: r.error.issues.map((i) => `${i.path.join('.') || c}: ${i.message}`).join('; ') });
    });
    (ds as unknown as Record<CollectionName, unknown[]>)[c] = out;
  }
  return { dataset: datasetSchema.parse(ds), rejected };
}

function parseJSONText(text: string): { dataset: Dataset; rejected: ParsedImport['rejected']; warnings: string[] } {
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch (err) {
    throw new Error(`JSON inválido: ${err instanceof Error ? err.message : String(err)}`, { cause: err });
  }
  const warnings: string[] = [];
  if (raw && typeof raw === 'object' && !Array.isArray(raw) && 'format' in raw && (raw as { format: unknown }).format !== DATA_FORMAT)
    warnings.push(`Formato "${String((raw as { format: unknown }).format)}" diferente do esperado; tentando importar mesmo assim.`);
  let migrated: Record<string, unknown>;
  try {
    migrated = migrateDataset(raw) as Record<string, unknown>;
  } catch (err) {
    if (err instanceof UnsupportedVersionError)
      throw new Error('Este arquivo foi criado por uma versão mais nova do aplicativo. Atualize o aplicativo para importá-lo.', { cause: err });
    throw err;
  }
  const { dataset, rejected } = validateDataset(migrated);
  return { dataset, rejected, warnings };
}

export async function parseImportFile(file: File | Blob, opts: { password?: string; csv?: CsvContext; name?: string } = {}): Promise<ParsedImport> {
  const name = (opts.name ?? (file as File).name ?? '').toLowerCase();
  let bytes: Uint8Array = new Uint8Array(await file.arrayBuffer());
  let kind: ParsedImport['kind'] = 'json';

  if (isEncryptedFile(bytes)) {
    if (!opts.password) throw new PasswordRequiredError();
    bytes = (await decryptFile(bytes, opts.password)).data;
    kind = 'encrypted';
  }

  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (isZip) {
    if (kind !== 'encrypted') kind = 'zip';
    let entries: Record<string, Uint8Array>;
    try {
      entries = unzipSync(bytes);
    } catch (err) {
      throw new Error('Não foi possível abrir o arquivo ZIP (arquivo corrompido?).', { cause: err });
    }
    const dataBytes = entries[BACKUP_DATA_FILE] ?? Object.entries(entries).find(([k]) => k.endsWith('.json') && !k.endsWith(BACKUP_MANIFEST_FILE))?.[1];
    if (!dataBytes) throw new Error(`O ZIP não contém ${BACKUP_DATA_FILE}.`);
    const manifest = entries[BACKUP_MANIFEST_FILE] ? (JSON.parse(strFromU8(entries[BACKUP_MANIFEST_FILE])) as BackupManifest) : null;
    const warnings: string[] = [];
    if (manifest?.sha256) {
      const actual = await sha256Hex(dataBytes);
      if (actual !== manifest.sha256) warnings.push('A soma de verificação dos dados não confere com o manifesto: o arquivo pode ter sido alterado ou corrompido.');
    }
    const parsed = parseJSONText(strFromU8(dataBytes));
    const blobs = new Map<string, { bytes: Uint8Array; type: string }>();
    const types = new Map((manifest?.media ?? []).map((m) => [m.id, m.type]));
    for (const [path, content] of Object.entries(entries)) {
      if (!path.startsWith('media/') || path.endsWith('/')) continue;
      const id = decodeURIComponent(path.slice(6));
      blobs.set(id, { bytes: content, type: types.get(id) ?? 'application/octet-stream' });
    }
    const missing = [...referencedBlobIds(parsed.dataset)].filter((id) => !blobs.has(id));
    if (missing.length) warnings.push(`${missing.length} arquivo(s) de mídia referenciado(s) não estão no backup.`);
    return { kind, dataset: parsed.dataset, blobs, manifest, rejected: parsed.rejected, warnings: [...parsed.warnings, ...warnings], newPeople: [], newCategories: [] };
  }

  const text = new TextDecoder().decode(bytes);
  const looksCsv = name.endsWith('.csv') || (!/^\s*[[{]/.test(text.replace(/^\uFEFF/, '')) && text.includes(','));
  if (looksCsv) {
    const ctx = opts.csv ?? { categories: [], people: [] };
    const result = csvToEvents(text, ctx);
    const ds = emptyDataset();
    ds.profile = null;
    ds.events = result.events;
    return {
      kind: 'csv',
      dataset: ds,
      blobs: new Map(),
      manifest: null,
      rejected: result.errors.map((e) => ({ collection: 'events', index: e.line, message: `linha ${e.line}: ${e.message}` })),
      warnings: [],
      newPeople: result.newPeople,
      newCategories: result.newCategories,
    };
  }
  const parsed = parseJSONText(text);
  return { kind: 'json', dataset: parsed.dataset, blobs: new Map(), manifest: null, rejected: parsed.rejected, warnings: parsed.warnings, newPeople: [], newCategories: [] };
}

/**
 * Ajusta o conteúdo recebido ao espaço atual antes da análise:
 * linhas de CSV com id existente só alteram as colunas presentes no CSV.
 */
export function prepareIncoming(parsed: ParsedImport, current: Dataset): Dataset {
  if (parsed.kind === 'csv') return { ...parsed.dataset, events: overlayCsvEvents(parsed.dataset.events, current.events) };
  if (parsed.kind === 'json') return linkReferencesByName(parsed.dataset, current);
  return parsed.dataset;
}

/**
 * Em JSON gerado fora do aplicativo, pessoas e categorias podem vir por nome
 * ("Mamãe", "Linguagem expressiva"). Liga cada nome a um id existente (sem
 * diferenciar acentos/maiúsculas, incluindo apelidos); nomes desconhecidos viram
 * `nova:<nome>` e são criados na importação, depois da revisão.
 */
export function linkReferencesByName(incoming: Dataset, current: Dataset): Dataset {
  const personByKey = new Map<string, string>();
  for (const p of [...current.people, ...incoming.people].filter((x) => !x.deletedAt)) {
    personByKey.set(p.id, p.id);
    personByKey.set(normalizeText(p.name), p.id);
    if (p.nickname) personByKey.set(normalizeText(p.nickname), p.id);
  }
  const catByKey = new Map<string, string>();
  for (const c of [...current.categories, ...incoming.categories]) {
    catByKey.set(c.id, c.id);
    catByKey.set(normalizeText(c.label), c.id);
  }
  const person = (v: string) => (v.startsWith('nova:') ? v : (personByKey.get(v) ?? personByKey.get(normalizeText(v)) ?? `nova:${v.trim()}`));
  const category = (v: string) => (v.startsWith('nova:') ? v : (catByKey.get(v) ?? catByKey.get(normalizeText(v)) ?? `nova:${v.trim()}`));
  const known = (ids: string[]) => ids.map((v) => personByKey.get(v) ?? personByKey.get(normalizeText(v))).filter((v): v is string => !!v);
  return {
    ...incoming,
    events: incoming.events.map((e) => ({
      ...e,
      people: [...new Set(e.people.filter((v) => v.trim()).map(person))],
      categories: [...new Set(e.categories.filter((v) => v.trim()).map(category))],
      primaryCategory: e.primaryCategory ? category(e.primaryCategory) : e.primaryCategory,
    })),
    words: incoming.words.map((w) => ({ ...w, saidTo: known(w.saidTo) })),
    stories: incoming.stories.map((st) => ({ ...st, people: known(st.people) })),
  };
}

/** Pessoas e categorias que a importação vai criar (marcadas como `nova:`). */
export function pendingNewReferences(ds: Dataset): { people: string[]; categories: string[] } {
  const people = new Set<string>();
  const categories = new Set<string>();
  for (const e of ds.events) {
    for (const p of e.people) if (p.startsWith('nova:')) people.add(p.slice(5));
    for (const c of [...e.categories, e.primaryCategory ?? '']) if (c.startsWith('nova:')) categories.add(c.slice(5));
  }
  return { people: [...people], categories: [...categories] };
}

// --------------------------------------------------------------------------
// Análise de duplicados e plano de importação
// --------------------------------------------------------------------------

export interface CollectionPlan {
  incoming: number;
  added: number;
  updated: number;
  identical: number;
  /** Mesmo id, versão local mais recente (mantida no modo mesclar). */
  olderIgnored: number;
  /** Conteúdo igual a um registro existente com outro id (provável duplicado). */
  contentDuplicates: number;
}

export interface ImportPlan {
  collections: Record<CollectionName, CollectionPlan>;
  duplicateEvents: Array<{ incoming: MemoryEvent; existing: MemoryEvent }>;
  profileChange: boolean;
  blobCount: number;
}

function stable(v: unknown): string {
  return JSON.stringify(v, (_k, val) =>
    val && typeof val === 'object' && !Array.isArray(val) ? Object.fromEntries(Object.entries(val).sort(([a], [b]) => a.localeCompare(b))) : val,
  );
}

export function eventContentKey(e: Pick<MemoryEvent, 'date' | 'title'>): string {
  return `${e.date ?? 'sem-data'}|${normalizeText(e.title)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()}`;
}

export function analyzeImport(current: Dataset, incoming: Dataset, blobCount = 0): ImportPlan {
  const collections = {} as Record<CollectionName, CollectionPlan>;
  for (const c of COLLECTIONS) {
    const existing = new Map((current[c] as Array<{ id: string; updatedAt?: string | null }>).map((x) => [x.id, x]));
    const plan: CollectionPlan = { incoming: (incoming[c] as unknown[]).length, added: 0, updated: 0, identical: 0, olderIgnored: 0, contentDuplicates: 0 };
    for (const item of incoming[c] as Array<{ id: string; updatedAt?: string | null }>) {
      const cur = existing.get(item.id);
      if (!cur) plan.added++;
      else if (stable(cur) === stable(item)) plan.identical++;
      else if (cur.updatedAt && item.updatedAt && cur.updatedAt > item.updatedAt) plan.olderIgnored++;
      else plan.updated++;
    }
    collections[c] = plan;
  }
  const byContent = new Map(current.events.map((e) => [eventContentKey(e), e]));
  const ids = new Set(current.events.map((e) => e.id));
  const duplicateEvents: ImportPlan['duplicateEvents'] = [];
  for (const e of incoming.events) {
    if (ids.has(e.id)) continue;
    const match = byContent.get(eventContentKey(e));
    if (match) duplicateEvents.push({ incoming: e, existing: match });
  }
  collections.events.contentDuplicates = duplicateEvents.length;
  return { collections, duplicateEvents, profileChange: !!incoming.profile && stable(incoming.profile) !== stable(current.profile), blobCount };
}

// --------------------------------------------------------------------------
// Aplicação
// --------------------------------------------------------------------------

export interface ApplyOptions {
  mode: 'merge' | 'replace';
  /** Ignora acontecimentos novos que parecem duplicados por conteúdo (mesma data e título). */
  skipContentDuplicates: boolean;
  /** Substitui o perfil pelo do arquivo (no modo mesclar). */
  importProfile: boolean;
}

/** Cria pessoas e categorias novas citadas por nome em CSV e troca os marcadores "nova:" pelos ids. */
export function resolveNewReferences(incoming: Dataset, current: Dataset): Dataset {
  const people = [...current.people, ...incoming.people];
  const categories = [...current.categories, ...incoming.categories];
  const personIds = new Map<string, string>();
  const catIds = new Map<string, string>();
  const now = nowISO();
  const ensurePerson = (name: string) => {
    const key = normalizeText(name);
    if (personIds.has(key)) return personIds.get(key)!;
    let id = slugify(name) || 'pessoa';
    let n = 2;
    while (people.some((p) => p.id === id)) id = `${slugify(name)}-${n++}`;
    const p = personSchema.parse({ id, name, relation: 'outro', createdAt: now, updatedAt: now, order: people.length });
    people.push(p);
    incoming.people.push(p);
    personIds.set(key, id);
    return id;
  };
  const ensureCategory = (label: string) => {
    const key = normalizeText(label);
    if (catIds.has(key)) return catIds.get(key)!;
    let id = slugify(label) || 'categoria';
    let n = 2;
    while (categories.some((c) => c.id === id)) id = `${slugify(label)}-${n++}`;
    const colors = CATEGORY_PALETTE[categories.length % CATEGORY_PALETTE.length];
    const c = categorySchema.parse({ id, label, color: colors.color, colorDeep: colors.colorDeep, order: categories.length, builtIn: false });
    categories.push(c);
    incoming.categories.push(c);
    catIds.set(key, id);
    return id;
  };
  incoming.events = incoming.events.map((e) => ({
    ...e,
    people: e.people.map((p) => (p.startsWith('nova:') ? ensurePerson(p.slice(5)) : p)),
    categories: e.categories.map((c) => (c.startsWith('nova:') ? ensureCategory(c.slice(5)) : c)),
    primaryCategory: e.primaryCategory?.startsWith('nova:') ? ensureCategory(e.primaryCategory.slice(5)) : e.primaryCategory,
  }));
  return incoming;
}

export async function applyImport(
  adapter: StorageAdapter,
  current: Dataset,
  incomingRaw: Dataset,
  blobs: ParsedImport['blobs'],
  opts: ApplyOptions,
): Promise<{ written: number; blobs: number }> {
  const incoming = resolveNewReferences(structuredClone(incomingRaw), current);
  let written = 0;
  if (opts.mode === 'replace') {
    for (const c of COLLECTIONS) await adapter.clear(c);
    for (const id of await adapter.listBlobIds()) await adapter.removeBlob(id);
  }
  const skip = new Set(opts.skipContentDuplicates && opts.mode === 'merge' ? analyzeImport(current, incoming).duplicateEvents.map((d) => d.incoming.id) : []);
  for (const c of COLLECTIONS) {
    const existing = new Map(opts.mode === 'merge' ? (current[c] as Array<{ id: string; updatedAt?: string | null }>).map((x) => [x.id, x]) : []);
    const items = (incoming[c] as Array<{ id: string; updatedAt?: string | null }>).filter((item) => {
      if (c === 'events' && skip.has(item.id)) return false;
      const cur = existing.get(item.id);
      if (!cur) return true;
      if (stable(cur) === stable(item)) return false;
      if (cur.updatedAt && item.updatedAt && cur.updatedAt > item.updatedAt) return false;
      return true;
    });
    if (c === 'events') {
      // Registra a importação no histórico de cada acontecimento.
      for (const item of items as MemoryEvent[]) item.history = [...item.history, { at: nowISO(), action: 'imported' as const, fields: [], note: null }].slice(-50);
    }
    if (items.length) await adapter.putMany(c, items as never);
    written += items.length;
  }
  if (incoming.profile && (opts.mode === 'replace' || opts.importProfile)) await adapter.putProfile({ ...incoming.profile, updatedAt: nowISO() });
  let blobCount = 0;
  for (const [id, { bytes, type }] of blobs) {
    await adapter.putBlob(id, new Blob([bytes as BlobPart], { type }));
    blobCount++;
  }
  return { written, blobs: blobCount };
}

/** Remove arquivos de mídia que não são referenciados por nenhum registro. */
export async function cleanOrphanBlobs(adapter: StorageAdapter, dataset: Dataset, draftsMedia: string[] = []): Promise<{ removed: number; bytes: number }> {
  const referenced = referencedBlobIds(dataset);
  for (const id of draftsMedia) referenced.add(id);
  let removed = 0;
  let bytes = 0;
  for (const id of await adapter.listBlobIds()) {
    const baseId = id.replace(/__thumb$/, '');
    if (referenced.has(baseId) || referenced.has(id)) continue;
    const blob = await adapter.getBlob(id);
    bytes += blob?.size ?? 0;
    await adapter.removeBlob(id);
    removed++;
  }
  return { removed, bytes };
}

// --------------------------------------------------------------------------
// Histórico de backups (guardado no espaço ativo)
// --------------------------------------------------------------------------

export interface BackupRecord {
  at: string;
  kind: 'zip' | 'encrypted' | 'json' | 'csv' | 'pdf';
  events: number;
  media: number;
  size: number;
}

export async function recordBackup(adapter: StorageAdapter, rec: BackupRecord) {
  const list = (await adapter.getMeta<BackupRecord[]>('backupHistory')) ?? [];
  await adapter.putMeta('backupHistory', [rec, ...list].slice(0, 30));
}

export async function backupHistory(adapter: StorageAdapter): Promise<BackupRecord[]> {
  return (await adapter.getMeta<BackupRecord[]>('backupHistory')) ?? [];
}

export function downloadBytes(bytes: Uint8Array | string, filename: string, type: string) {
  const blob = new Blob([typeof bytes === 'string' ? bytes : (bytes as BlobPart)], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function backupFileName(ext: string, isDemo: boolean, date = new Date()) {
  const stamp = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  return `universo-vicente-${isDemo ? 'demo-' : ''}backup-${stamp}.${ext}`;
}
