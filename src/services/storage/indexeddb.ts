import { openDB, deleteDB, type IDBPDatabase } from 'idb';
import { COLLECTIONS, type CollectionName, type CollectionTypes, type Profile } from '@/domain/schema';
import type { RecordCodec, StorageAdapter, StoredRecordBody } from './types';

const DB_VERSION = 1;
const STORES = [...COLLECTIONS, 'profile', 'meta', 'blobs', 'vault'] as const;

type StoredRow = { key: string } & StoredRecordBody;

export function databaseName(spaceId: string): string {
  return `universo-vicente-${spaceId}`;
}

export async function openSpaceDatabase(spaceId: string): Promise<IDBPDatabase> {
  return openDB(databaseName(spaceId), DB_VERSION, {
    upgrade(db) {
      for (const store of STORES) {
        if (!db.objectStoreNames.contains(store)) db.createObjectStore(store, { keyPath: 'key' });
      }
    },
    blocking() {
      // Outra aba pediu atualização do banco: fecha esta conexão para não bloquear.
    },
  });
}

export async function deleteSpaceDatabase(spaceId: string): Promise<void> {
  await deleteDB(databaseName(spaceId));
}

function randomKey(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Adaptador IndexedDB. Em modo criptografado, as chaves de armazenamento são
 * aleatórias (não revelam ids nem datas) e o mapeamento id → chave é mantido
 * em memória após a leitura inicial.
 */
export class IndexedDBAdapter implements StorageAdapter {
  readonly kind = 'indexeddb' as const;
  readonly encrypted: boolean;
  readonly id: string;
  private keyMaps = new Map<string, Map<string, string>>();
  private db: IDBPDatabase;
  private codec: RecordCodec;

  constructor(id: string, db: IDBPDatabase, codec: RecordCodec) {
    this.id = id;
    this.db = db;
    this.codec = codec;
    this.encrypted = codec.encrypted;
  }

  private keyFor(collection: string, id: string, create = true): string | undefined {
    if (!this.encrypted) return id;
    let map = this.keyMaps.get(collection);
    if (!map) {
      map = new Map();
      this.keyMaps.set(collection, map);
    }
    let key = map.get(id);
    if (!key && create) {
      key = randomKey();
      map.set(id, key);
    }
    return key;
  }

  async getAll<K extends CollectionName>(collection: K): Promise<CollectionTypes[K][]> {
    const rows = (await this.db.getAll(collection)) as StoredRow[];
    const map = new Map<string, string>();
    const out: CollectionTypes[K][] = [];
    for (const row of rows) {
      const { key, ...body } = row;
      const value = await this.codec.decode<CollectionTypes[K]>(body as StoredRecordBody);
      map.set(value.id, key);
      out.push(value);
    }
    this.keyMaps.set(collection, map);
    return out;
  }

  async put<K extends CollectionName>(collection: K, item: CollectionTypes[K]): Promise<void> {
    const body = await this.codec.encode(item);
    await this.db.put(collection, { key: this.keyFor(collection, item.id), ...body });
  }

  async putMany<K extends CollectionName>(collection: K, items: CollectionTypes[K][]): Promise<void> {
    const rows: StoredRow[] = [];
    for (const item of items) rows.push({ key: this.keyFor(collection, item.id)!, ...(await this.codec.encode(item)) });
    const tx = this.db.transaction(collection, 'readwrite');
    await Promise.all([...rows.map((row) => tx.store.put(row)), tx.done]);
  }

  async remove(collection: CollectionName, id: string): Promise<void> {
    const key = this.keyFor(collection, id, false);
    if (!key) return;
    await this.db.delete(collection, key);
    this.keyMaps.get(collection)?.delete(id);
  }

  async clear(collection: CollectionName): Promise<void> {
    await this.db.clear(collection);
    this.keyMaps.delete(collection);
  }

  async getProfile(): Promise<Profile | null> {
    const row = (await this.db.get('profile', 'profile')) as StoredRow | undefined;
    if (!row) return null;
    const { key: _key, ...body } = row;
    return this.codec.decode<Profile>(body as StoredRecordBody);
  }

  async putProfile(profile: Profile): Promise<void> {
    await this.db.put('profile', { key: 'profile', ...(await this.codec.encode(profile)) });
  }

  async getMeta<T>(key: string): Promise<T | null> {
    const row = (await this.db.get('meta', key)) as StoredRow | undefined;
    if (!row) return null;
    const { key: _key, ...body } = row;
    return this.codec.decode<T>(body as StoredRecordBody);
  }

  async putMeta<T>(key: string, value: T): Promise<void> {
    await this.db.put('meta', { key, ...(await this.codec.encode(value)) });
  }

  async removeMeta(key: string): Promise<void> {
    await this.db.delete('meta', key);
  }

  async putBlob(id: string, blob: Blob): Promise<void> {
    const data = await blob.arrayBuffer();
    const body = await this.codec.encodeBytes(data);
    await this.db.put('blobs', { key: id, mime: blob.type, size: blob.size, ...body });
  }

  async getBlob(id: string): Promise<Blob | null> {
    const row = (await this.db.get('blobs', id)) as (StoredRow & { mime: string }) | undefined;
    if (!row) return null;
    const { key: _key, mime, ...body } = row;
    const data = await this.codec.decodeBytes(body as StoredRecordBody);
    return new Blob([data], { type: mime });
  }

  async removeBlob(id: string): Promise<void> {
    await this.db.delete('blobs', id);
  }

  async listBlobIds(): Promise<string[]> {
    return (await this.db.getAllKeys('blobs')) as string[];
  }

  async blobBytes(): Promise<number> {
    let total = 0;
    let cursor = await this.db.transaction('blobs').store.openCursor();
    while (cursor) {
      total += (cursor.value as { size?: number }).size ?? 0;
      cursor = await cursor.continue();
    }
    return total;
  }

  async wipe(): Promise<void> {
    for (const store of STORES) {
      if (store === 'vault') continue;
      await this.db.clear(store);
    }
    this.keyMaps.clear();
  }

  close(): void {
    this.db.close();
    this.keyMaps.clear();
  }
}
