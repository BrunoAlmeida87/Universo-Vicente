import type { CollectionName, CollectionTypes, Profile } from '@/domain/schema';

/**
 * Interface de persistência.
 *
 * Toda a aplicação conversa apenas com esta interface. A implementação atual
 * usa IndexedDB local (com ou sem criptografia). Um serviço privado autenticado
 * (ex.: servidor da família) pode ser adicionado no futuro implementando os
 * mesmos métodos — sem alterar páginas, componentes ou regras de negócio.
 */
export interface StorageAdapter {
  readonly id: string;
  readonly kind: 'indexeddb' | 'memory' | 'remote';
  readonly encrypted: boolean;

  getAll<K extends CollectionName>(collection: K): Promise<CollectionTypes[K][]>;
  put<K extends CollectionName>(collection: K, item: CollectionTypes[K]): Promise<void>;
  putMany<K extends CollectionName>(collection: K, items: CollectionTypes[K][]): Promise<void>;
  remove(collection: CollectionName, id: string): Promise<void>;
  clear(collection: CollectionName): Promise<void>;

  getProfile(): Promise<Profile | null>;
  putProfile(profile: Profile): Promise<void>;

  getMeta<T>(key: string): Promise<T | null>;
  putMeta<T>(key: string, value: T): Promise<void>;
  removeMeta(key: string): Promise<void>;

  putBlob(id: string, blob: Blob): Promise<void>;
  getBlob(id: string): Promise<Blob | null>;
  removeBlob(id: string): Promise<void>;
  listBlobIds(): Promise<string[]>;
  blobBytes(): Promise<number>;

  /** Remove todos os dados deste espaço (irreversível). */
  wipe(): Promise<void>;
  close(): void;
}

export interface RecordCodec {
  readonly encrypted: boolean;
  encode(value: unknown): Promise<StoredRecordBody>;
  decode<T>(stored: StoredRecordBody): Promise<T>;
  encodeBytes(data: ArrayBuffer): Promise<StoredRecordBody>;
  decodeBytes(stored: StoredRecordBody): Promise<ArrayBuffer>;
}

export type StoredRecordBody = { v: unknown } | { iv: string; ct: ArrayBuffer } | { bytes: ArrayBuffer };
