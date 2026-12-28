import { describe, expect, it } from 'vitest';
import { migrateDataset, UnsupportedVersionError } from './migrations';
import { DATA_FORMAT, SCHEMA_VERSION } from './schema';

describe('migrações do formato', () => {
  it('converte uma lista simples (versão 0) para a versão atual', () => {
    const out = migrateDataset([{ id: 'a', title: 'x' }]);
    expect(out).toMatchObject({ format: DATA_FORMAT, schemaVersion: SCHEMA_VERSION, events: [{ id: 'a' }] });
  });
  it('mantém arquivos já atuais', () => {
    const data = { format: DATA_FORMAT, schemaVersion: SCHEMA_VERSION, events: [] };
    expect(migrateDataset(data)).toEqual(data);
  });
  it('recusa versões mais novas que a suportada', () => {
    expect(() => migrateDataset({ schemaVersion: SCHEMA_VERSION + 1 })).toThrow(UnsupportedVersionError);
  });
  it('recusa conteúdo que não é objeto nem lista', () => {
    expect(() => migrateDataset('texto')).toThrow();
  });
});
