import { getActiveAdapter, hasActiveAdapter } from '@/services/repository';
import { THUMB_SUFFIX } from './processing';

/**
 * Cache de URLs de objetos (blob:) para mídias armazenadas localmente.
 * Ao bloquear o cofre, todas as URLs são revogadas.
 */
const urls = new Map<string, string>();
const pending = new Map<string, Promise<string | null>>();

export async function getBlobUrl(blobId: string): Promise<string | null> {
  const cached = urls.get(blobId);
  if (cached) return cached;
  const inflight = pending.get(blobId);
  if (inflight) return inflight;
  const task = (async () => {
    if (!hasActiveAdapter()) return null;
    const blob = await getActiveAdapter().getBlob(blobId);
    if (!blob) return null;
    const url = URL.createObjectURL(blob);
    urls.set(blobId, url);
    return url;
  })().finally(() => pending.delete(blobId));
  pending.set(blobId, task);
  return task;
}

/** Usa a miniatura se existir, senão o arquivo original. */
export async function getThumbUrl(blobId: string): Promise<string | null> {
  const thumb = await getBlobUrl(blobId + THUMB_SUFFIX);
  return thumb ?? getBlobUrl(blobId);
}

export function getCachedUrl(blobId: string): string | undefined {
  return urls.get(blobId);
}

export function forgetBlobUrl(blobId: string) {
  for (const key of [blobId, blobId + THUMB_SUFFIX]) {
    const url = urls.get(key);
    if (url) URL.revokeObjectURL(url);
    urls.delete(key);
  }
}

export function revokeAllBlobUrls() {
  for (const url of urls.values()) URL.revokeObjectURL(url);
  urls.clear();
  pending.clear();
}

/** Resolve uma URL pública relativa (mídias de demonstração) respeitando o caminho base. */
export function publicAssetUrl(path: string): string {
  if (/^(https?:|blob:|data:)/.test(path)) return path;
  return `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`;
}
