import { DEFAULT_CATEGORIES } from '@/domain/categories';
import { nowISO } from '@/lib/ids';
import type { StorageAdapter } from './storage/types';
import { analyzeImport, applyImport, parseImportFile, prepareIncoming, recordBackup } from './backup';
import { loadDataset } from './repository';

/**
 * Dados do site: o arquivo `public/dados/vicente.json` é publicado com o aplicativo
 * (por decisão da família) e copiado para o navegador na primeira visita.
 *
 * A cada abertura o arquivo é lido de novo. Se mudou, entra como uma importação
 * incremental pelo `id`: registros novos são acrescentados, os alterados no arquivo
 * são atualizados, e o que foi editado neste navegador é mantido. Nada é apagado.
 */
export const SITE_DATA_FILE = 'dados/vicente.json';
const HASH_KEY = 'siteDataHash';
const SYNC_KEY = 'siteDataSync';

export interface SiteSync {
  at: string;
  /** Soma de verificação do arquivo aplicado. */
  hash: string;
  asOf: string | null;
  added: number;
  updated: number;
  keptLocal: number;
  rejected: number;
}

export type SiteSyncOutcome =
  { status: 'applied'; sync: SiteSync } | { status: 'unchanged'; sync: SiteSync | null } | { status: 'unavailable'; sync: SiteSync | null; message: string };

export function siteDataUrl(base = import.meta.env.BASE_URL): string {
  return `${base}${SITE_DATA_FILE}`;
}

/** Lê o arquivo publicado. Devolve `null` quando não há arquivo ou não há conexão. */
export async function fetchSiteData(url = siteDataUrl()): Promise<string | null> {
  try {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function lastSiteSync(adapter: StorageAdapter): Promise<SiteSync | null> {
  return adapter.getMeta<SiteSync>(SYNC_KEY);
}

/** Aplica o texto do arquivo de dados ao espaço, se ele mudou desde a última vez. */
export async function syncSiteData(adapter: StorageAdapter, text: string, opts: { force?: boolean } = {}): Promise<SiteSyncOutcome> {
  const hash = await sha256(text);
  const previous = await lastSiteSync(adapter);
  if (!opts.force && (await adapter.getMeta<string>(HASH_KEY)) === hash) return { status: 'unchanged', sync: previous };

  const parsed = await parseImportFile(new Blob([text], { type: 'application/json' }), { name: 'vicente.json' });
  if (!(await adapter.getAll('categories')).length) await adapter.putMany('categories', DEFAULT_CATEGORIES);
  const current = await loadDataset(adapter);
  const incoming = prepareIncoming(parsed, current);
  const plan = analyzeImport(current, incoming);
  const sum = (k: 'added' | 'updated' | 'keptLocal' | 'identical') => Object.values(plan.collections).reduce((n, c) => n + c[k], 0);
  await applyImport(adapter, current, incoming, parsed.blobs, { mode: 'merge', skipContentDuplicates: false, importProfile: true, overwriteLocal: false });

  const sync: SiteSync = {
    at: nowISO(),
    hash,
    asOf: parsed.sourceInfo?.asOf ?? null,
    added: sum('added'),
    updated: sum('updated'),
    keptLocal: sum('keptLocal'),
    rejected: parsed.rejected.length,
  };
  if (sync.added || sync.updated || sync.keptLocal || !previous) {
    await recordBackup(adapter, {
      at: sync.at,
      kind: 'json',
      events: incoming.events.length,
      media: 0,
      size: text.length,
      direction: 'import',
      summary: { added: sync.added, updated: sync.updated, kept: sync.keptLocal, identical: sum('identical') },
      notes: parsed.sourceInfo?.notes ?? [],
      asOf: sync.asOf,
    });
  }
  await adapter.putMeta(HASH_KEY, hash);
  await adapter.putMeta(SYNC_KEY, sync);
  return { status: 'applied', sync };
}
