import { COLLECTIONS, COLLECTION_SCHEMAS, datasetSchema, profileSchema, type CollectionName, type Dataset, type Profile } from '@/domain/schema';
import { DEFAULT_CATEGORIES } from '@/domain/categories';
import type { StorageAdapter } from './storage/types';
import { buildDemoDataset } from '@/data/demo/buildDemo';
import { demoArtwork } from '@/data/demo/artwork';
import { synthMelody } from '@/data/demo/audio';
import { todayISO } from '@/lib/dates';

/** Adaptador ativo (um por vez). Mantido fora do estado React para não ser serializado. */
let active: StorageAdapter | null = null;

export function setActiveAdapter(adapter: StorageAdapter | null) {
  if (active && active !== adapter) active.close();
  active = adapter;
}

export function getActiveAdapter(): StorageAdapter {
  if (!active) throw new Error('Nenhum espaço de dados aberto.');
  return active;
}

export function hasActiveAdapter(): boolean {
  return active !== null;
}

export function defaultProfile(): Profile {
  return profileSchema.parse({ displayName: 'Vicente' });
}

export async function loadDataset(adapter: StorageAdapter): Promise<Dataset> {
  const raw: Record<string, unknown> = {};
  for (const c of COLLECTIONS) raw[c] = await adapter.getAll(c);
  raw.profile = (await adapter.getProfile()) ?? defaultProfile();
  if (!(raw.categories as unknown[]).length) raw.categories = DEFAULT_CATEGORIES;
  // Validação leve: registros corrompidos são descartados individualmente em vez de bloquear tudo.
  const parsed = datasetSchema.safeParse(raw);
  if (parsed.success) return parsed.data;
  console.warn('Dados com inconsistências; aplicando validação por registro.', parsed.error);
  const ds = datasetSchema.parse({ profile: profileSchema.safeParse(raw.profile).data ?? defaultProfile() });
  const target = ds as unknown as Record<CollectionName, unknown[]>;
  for (const c of COLLECTIONS) {
    const schema = COLLECTION_SCHEMAS[c];
    target[c] = (raw[c] as unknown[]).flatMap((v) => {
      const r = schema.safeParse(v);
      return r.success ? [r.data] : [];
    });
  }
  if (!ds.categories.length) ds.categories = DEFAULT_CATEGORIES;
  return ds;
}

export async function writeDataset(adapter: StorageAdapter, dataset: Dataset, mode: 'replace' | 'merge'): Promise<void> {
  for (const c of COLLECTIONS) {
    if (mode === 'replace') await adapter.clear(c);
    const items = dataset[c] as Array<{ id: string }>;
    if (items.length) await adapter.putMany(c as CollectionName, items as never);
  }
  if (dataset.profile) await adapter.putProfile(dataset.profile);
}

/** Popula o espaço de demonstração com dados fictícios e mídias geradas por código. */
export async function seedDemo(adapter: StorageAdapter, today = todayISO()): Promise<Dataset> {
  const { dataset, blobs } = buildDemoDataset(today);
  await adapter.wipe();
  await writeDataset(adapter, dataset, 'replace');
  for (const spec of blobs) {
    if (spec.kind === 'art') {
      const svg = demoArtwork(spec.scene ?? 'sky', spec.seed ?? 1, spec.width, spec.height);
      await adapter.putBlob(spec.blobId, new Blob([svg], { type: 'image/svg+xml' }));
    } else {
      await adapter.putBlob(spec.blobId, synthMelody(spec.melody ?? 'palavra'));
    }
  }
  await adapter.putMeta('demoSeededAt', new Date().toISOString());
  return dataset;
}
