import type { IDBPDatabase } from 'idb';
import {
  PBKDF2_ITERATIONS,
  WrongPasswordError,
  deriveKeyFromPassword,
  fromBase64,
  generateDataKey,
  randomBytes,
  toBase64,
  unwrapDataKey,
  wrapDataKey,
} from '@/services/crypto/crypto';
import { aesCodec, plainCodec } from './codecs';
import { IndexedDBAdapter, databaseName, deleteSpaceDatabase, openSpaceDatabase } from './indexeddb';
import type { StorageAdapter } from './types';

/**
 * Espaços de dados:
 * - "site": os dados do Vicente publicados com o site (`dados/vicente.json`), copiados
 *   para o navegador sem senha. Edições feitas no aplicativo ficam neste navegador.
 * - "demo": dados fictícios de demonstração, sem criptografia, em banco separado.
 * - "private": cofre local criptografado com senha (AES-GCM + PBKDF2). Fora da
 *   interface por enquanto, por decisão da família; o código continua testado.
 * Os espaços nunca se misturam.
 */
export type SpaceId = 'site' | 'demo' | 'private';

export interface VaultRecord {
  key: 'vault';
  version: 1;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  wrappedKey: string;
  wrapIv: string;
  createdAt: string;
  updatedAt: string;
  hint: string | null;
}

interface DeviceKeyRecord {
  key: 'device';
  dataKey: CryptoKey;
  createdAt: string;
}

async function readVault(db: IDBPDatabase): Promise<VaultRecord | null> {
  return ((await db.get('vault', 'vault')) as VaultRecord | undefined) ?? null;
}

export async function databaseExists(spaceId: SpaceId): Promise<boolean> {
  if (typeof indexedDB.databases === 'function') {
    const list = await indexedDB.databases();
    return list.some((d) => d.name === databaseName(spaceId));
  }
  return true;
}

export async function vaultExists(): Promise<boolean> {
  if (!(await databaseExists('private'))) return false;
  const db = await openSpaceDatabase('private');
  try {
    return !!(await readVault(db));
  } finally {
    db.close();
  }
}

export async function vaultHint(): Promise<string | null> {
  if (!(await databaseExists('private'))) return null;
  const db = await openSpaceDatabase('private');
  try {
    return (await readVault(db))?.hint ?? null;
  } finally {
    db.close();
  }
}

export async function openSiteSpace(): Promise<StorageAdapter> {
  const db = await openSpaceDatabase('site');
  return new IndexedDBAdapter('site', db, plainCodec);
}

export async function openDemoSpace(): Promise<StorageAdapter> {
  const db = await openSpaceDatabase('demo');
  return new IndexedDBAdapter('demo', db, plainCodec);
}

export async function createVault(password: string, hint: string | null = null): Promise<StorageAdapter> {
  if (password.length < 8) throw new Error('A senha precisa ter pelo menos 8 caracteres.');
  const db = await openSpaceDatabase('private');
  if (await readVault(db)) {
    db.close();
    throw new Error('Já existe um cofre neste dispositivo.');
  }
  const salt = randomBytes(16);
  const kek = await deriveKeyFromPassword(password, salt);
  const dek = await generateDataKey();
  const { wrapped, iv } = await wrapDataKey(dek, kek);
  const now = new Date().toISOString();
  const record: VaultRecord = {
    key: 'vault',
    version: 1,
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    salt: toBase64(salt),
    wrappedKey: wrapped,
    wrapIv: iv,
    createdAt: now,
    updatedAt: now,
    hint: hint?.trim() || null,
  };
  await db.put('vault', record);
  // Recarrega a chave como não exportável para uso em memória.
  const memoryKey = await unwrapDataKey(wrapped, iv, kek, false);
  return new IndexedDBAdapter('private', db, aesCodec(memoryKey));
}

export async function unlockVault(password: string, rememberDevice = false): Promise<StorageAdapter> {
  const db = await openSpaceDatabase('private');
  const vault = await readVault(db);
  if (!vault) {
    db.close();
    throw new Error('Nenhum cofre encontrado neste dispositivo.');
  }
  const kek = await deriveKeyFromPassword(password, fromBase64(vault.salt), vault.iterations);
  let dek: CryptoKey;
  try {
    dek = await unwrapDataKey(vault.wrappedKey, vault.wrapIv, kek, false);
  } catch {
    db.close();
    throw new WrongPasswordError();
  }
  if (rememberDevice) {
    const record: DeviceKeyRecord = { key: 'device', dataKey: dek, createdAt: new Date().toISOString() };
    await db.put('vault', record);
  } else {
    await db.delete('vault', 'device');
  }
  return new IndexedDBAdapter('private', db, aesCodec(dek));
}

/** Desbloqueio sem senha quando o usuário optou por "manter desbloqueado neste dispositivo". */
export async function unlockWithDeviceKey(): Promise<StorageAdapter | null> {
  if (!(await databaseExists('private'))) return null;
  const db = await openSpaceDatabase('private');
  const record = (await db.get('vault', 'device')) as DeviceKeyRecord | undefined;
  if (!record?.dataKey) {
    db.close();
    return null;
  }
  return new IndexedDBAdapter('private', db, aesCodec(record.dataKey));
}

export async function hasDeviceKey(): Promise<boolean> {
  if (!(await databaseExists('private'))) return false;
  const db = await openSpaceDatabase('private');
  try {
    return !!(await db.get('vault', 'device'));
  } finally {
    db.close();
  }
}

export async function forgetDeviceKey(): Promise<void> {
  const db = await openSpaceDatabase('private');
  try {
    await db.delete('vault', 'device');
  } finally {
    db.close();
  }
}

export async function changeVaultPassword(currentPassword: string, newPassword: string, hint: string | null = null): Promise<void> {
  if (newPassword.length < 8) throw new Error('A nova senha precisa ter pelo menos 8 caracteres.');
  const db = await openSpaceDatabase('private');
  try {
    const vault = await readVault(db);
    if (!vault) throw new Error('Nenhum cofre encontrado.');
    const oldKek = await deriveKeyFromPassword(currentPassword, fromBase64(vault.salt), vault.iterations);
    let dek: CryptoKey;
    try {
      dek = await unwrapDataKey(vault.wrappedKey, vault.wrapIv, oldKek, true);
    } catch {
      throw new WrongPasswordError();
    }
    const salt = randomBytes(16);
    const newKek = await deriveKeyFromPassword(newPassword, salt);
    const { wrapped, iv } = await wrapDataKey(dek, newKek);
    await db.put('vault', {
      ...vault,
      iterations: PBKDF2_ITERATIONS,
      salt: toBase64(salt),
      wrappedKey: wrapped,
      wrapIv: iv,
      updatedAt: new Date().toISOString(),
      hint: hint?.trim() || null,
    } satisfies VaultRecord);
    await db.delete('vault', 'device');
  } finally {
    db.close();
  }
}

export async function verifyVaultPassword(password: string): Promise<boolean> {
  const db = await openSpaceDatabase('private');
  try {
    const vault = await readVault(db);
    if (!vault) return false;
    const kek = await deriveKeyFromPassword(password, fromBase64(vault.salt), vault.iterations);
    await unwrapDataKey(vault.wrappedKey, vault.wrapIv, kek, false);
    return true;
  } catch {
    return false;
  } finally {
    db.close();
  }
}

export async function destroySpace(spaceId: SpaceId): Promise<void> {
  await deleteSpaceDatabase(spaceId);
}
