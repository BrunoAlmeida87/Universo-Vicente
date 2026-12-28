import { DATA_FORMAT, SCHEMA_VERSION } from './schema';

/**
 * Migrações do formato de dados.
 *
 * Cada função recebe o objeto bruto na versão N e devolve na versão N+1.
 * Para criar a versão 2: incremente SCHEMA_VERSION em schema.ts e adicione
 * `2: (data) => {...}` aqui, convertendo os campos antigos.
 */
type RawObject = Record<string, unknown>;
type Migration = (data: RawObject) => RawObject;

export const MIGRATIONS: Record<number, Migration> = {
  // Versão 0 (arquivos sem schemaVersion, como listas geradas externamente) → 1
  1: (data) => ({ ...data, format: DATA_FORMAT, schemaVersion: 1 }),
};

export class UnsupportedVersionError extends Error {
  constructor(version: number) {
    super(`Este arquivo usa a versão ${version} do formato, mais nova que a suportada (${SCHEMA_VERSION}). Atualize o aplicativo.`);
  }
}

/** Aceita: dataset completo, `{ events: [...] }` ou uma lista simples de acontecimentos. */
export function coerceToDatasetShape(raw: unknown): RawObject {
  if (Array.isArray(raw)) return { events: raw, schemaVersion: 0 };
  if (raw && typeof raw === 'object') {
    const obj = raw as RawObject;
    if (!('schemaVersion' in obj)) return { ...obj, schemaVersion: 0 };
    return obj;
  }
  throw new Error('O arquivo não contém um objeto ou lista JSON válidos.');
}

export function migrateDataset(raw: unknown): RawObject {
  let data = coerceToDatasetShape(raw);
  let version = typeof data.schemaVersion === 'number' ? data.schemaVersion : 0;
  if (version > SCHEMA_VERSION) throw new UnsupportedVersionError(version);
  while (version < SCHEMA_VERSION) {
    const next = version + 1;
    const migration = MIGRATIONS[next];
    if (!migration) throw new Error(`Migração ausente para a versão ${next}`);
    data = migration(data);
    version = next;
  }
  return data;
}
