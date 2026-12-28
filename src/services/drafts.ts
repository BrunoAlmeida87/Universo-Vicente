/**
 * Rascunhos automáticos do formulário de memórias.
 * Ficam todos num único registro "drafts" do espaço ativo: no cofre, o conteúdo
 * e as chaves (que contêm identificadores) ficam criptografados juntos.
 */
import type { MemoryEvent } from '@/domain/schema';
import { getActiveAdapter, hasActiveAdapter } from '@/services/repository';

export interface StoredDraft {
  savedAt: string;
  form: MemoryEvent;
}

type DraftMap = Record<string, StoredDraft>;
const META_KEY = 'drafts';

async function readAll(): Promise<DraftMap> {
  if (!hasActiveAdapter()) return {};
  return (await getActiveAdapter().getMeta<DraftMap>(META_KEY)) ?? {};
}

export async function getDraft(key: string): Promise<StoredDraft | null> {
  return (await readAll())[key] ?? null;
}

export async function putDraft(key: string, draft: StoredDraft): Promise<void> {
  if (!hasActiveAdapter()) return;
  const all = await readAll();
  all[key] = draft;
  await getActiveAdapter().putMeta(META_KEY, all);
}

export async function removeDraft(key: string): Promise<void> {
  if (!hasActiveAdapter()) return;
  const all = await readAll();
  if (!(key in all)) return;
  delete all[key];
  await getActiveAdapter().putMeta(META_KEY, all);
}

export async function allDrafts(): Promise<DraftMap> {
  return readAll();
}

/** Blobs de mídia referenciados por rascunhos (não devem ser limpos como órfãos). */
export async function draftBlobIds(): Promise<string[]> {
  return Object.values(await readAll()).flatMap((d) => d.form.media.map((m) => m.blobId).filter((x): x is string => !!x));
}
