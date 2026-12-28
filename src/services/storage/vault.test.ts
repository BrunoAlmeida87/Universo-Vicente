import { afterEach, describe, expect, it } from 'vitest';
import { openDB } from 'idb';
import { changeVaultPassword, createVault, destroySpace, forgetDeviceKey, hasDeviceKey, unlockVault, unlockWithDeviceKey, vaultExists, verifyVaultPassword } from './spaces';
import { databaseName } from './indexeddb';
import { WrongPasswordError } from '@/services/crypto/crypto';
import { makeEvent } from '@/test/factories';

const PASSWORD = 'senha de teste bem longa';

async function rawRows(store: string) {
  const db = await openDB(databaseName('private'));
  try {
    return await db.getAll(store);
  } finally {
    db.close();
  }
}

afterEach(async () => {
  await destroySpace('private');
});

describe('cofre privado', () => {
  it('exige senha de pelo menos 8 caracteres', async () => {
    await expect(createVault('curta')).rejects.toThrow();
  });

  it('grava os registros criptografados, sem texto nem identificadores legíveis', async () => {
    const adapter = await createVault(PASSWORD, 'dica');
    await adapter.put('events', makeEvent({ id: 'ev-2025-06-01-segredo', title: 'Título confidencial de teste' }));
    await adapter.putProfile({ id: 'profile', displayName: 'Nome Secreto' } as never);
    await adapter.putBlob('blob-1', new Blob([new TextEncoder().encode('bytes-de-foto-ficticia')], { type: 'image/jpeg' }));
    adapter.close();

    const dump = JSON.stringify(await rawRows('events')) + JSON.stringify(await rawRows('profile'));
    expect(dump).not.toContain('confidencial');
    expect(dump).not.toContain('segredo');
    expect(dump).not.toContain('Nome Secreto');
    const blobs = await rawRows('blobs');
    expect(blobs).toHaveLength(1);
    expect(Object.prototype.toString.call(blobs[0].ct)).toBe('[object ArrayBuffer]');
    expect(blobs[0].ct.byteLength).toBeGreaterThan(16);
    expect(blobs[0].bytes).toBeUndefined();
    expect(new TextDecoder().decode(new Uint8Array(blobs[0].ct))).not.toContain('foto');
    expect(await vaultExists()).toBe(true);
  });

  it('desbloqueia com a senha correta e recusa a errada', async () => {
    const adapter = await createVault(PASSWORD);
    await adapter.put('events', makeEvent({ id: 'a', title: 'Primeiro sorriso (teste)' }));
    adapter.close();
    await expect(unlockVault('senha errada qualquer')).rejects.toBeInstanceOf(WrongPasswordError);
    const unlocked = await unlockVault(PASSWORD);
    const events = await unlocked.getAll('events');
    expect(events.map((e) => e.title)).toEqual(['Primeiro sorriso (teste)']);
    unlocked.close();
  });

  it('troca a senha sem recriptografar os dados', async () => {
    const adapter = await createVault(PASSWORD);
    await adapter.put('events', makeEvent({ id: 'a' }));
    adapter.close();
    await changeVaultPassword(PASSWORD, 'nova senha também longa');
    expect(await verifyVaultPassword(PASSWORD)).toBe(false);
    expect(await verifyVaultPassword('nova senha também longa')).toBe(true);
    const unlocked = await unlockVault('nova senha também longa');
    expect(await unlocked.getAll('events')).toHaveLength(1);
    unlocked.close();
  });

  it('“lembrar este aparelho” guarda uma chave não exportável que pode ser esquecida', async () => {
    (await createVault(PASSWORD)).close();
    (await unlockVault(PASSWORD, true)).close();
    expect(await hasDeviceKey()).toBe(true);
    const viaDevice = await unlockWithDeviceKey();
    expect(viaDevice).not.toBeNull();
    viaDevice?.close();
    await forgetDeviceKey();
    expect(await hasDeviceKey()).toBe(false);
    expect(await unlockWithDeviceKey()).toBeNull();
  });
});
