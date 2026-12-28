import { describe, expect, it } from 'vitest';
import { decryptFile, encryptFile, isEncryptedFile, passwordStrength, readEncryptedHeader, WrongPasswordError, PBKDF2_ITERATIONS } from './crypto';

const enc = new TextEncoder();

describe('arquivos criptografados', () => {
  it('criptografa e descriptografa com a mesma senha', async () => {
    const data = enc.encode('memórias fictícias de teste');
    const file = await encryptFile(new Uint8Array(data), 'uma senha longa de teste');
    expect(isEncryptedFile(file)).toBe(true);
    const header = readEncryptedHeader(file);
    expect(header).toMatchObject({ format: 'universo-vicente-encrypted', kdf: 'PBKDF2-SHA256', iterations: PBKDF2_ITERATIONS });
    // O conteúdo não aparece em texto claro.
    expect(new TextDecoder().decode(file)).not.toContain('memórias');
    const { data: out } = await decryptFile(file, 'uma senha longa de teste');
    expect(new TextDecoder().decode(out)).toBe('memórias fictícias de teste');
  });

  it('usa sal e vetor de inicialização novos a cada arquivo', async () => {
    const data = new Uint8Array(enc.encode('igual'));
    const a = readEncryptedHeader(await encryptFile(data, 'senha-123456'));
    const b = readEncryptedHeader(await encryptFile(data, 'senha-123456'));
    expect(a.salt).not.toBe(b.salt);
    expect(a.iv).not.toBe(b.iv);
  });

  it('recusa senha errada', async () => {
    const file = await encryptFile(new Uint8Array(enc.encode('x')), 'senha-correta-1');
    await expect(decryptFile(file, 'senha-errada-1')).rejects.toBeInstanceOf(WrongPasswordError);
  });

  it('detecta arquivo adulterado (autenticação do AES-GCM)', async () => {
    const file = await encryptFile(new Uint8Array(enc.encode('conteúdo')), 'senha-correta-1');
    file[file.length - 1] ^= 0xff;
    await expect(decryptFile(file, 'senha-correta-1')).rejects.toThrow();
  });

  it('não confunde outros arquivos com backups criptografados', () => {
    expect(isEncryptedFile(enc.encode('{"format":"universo-vicente"}'))).toBe(false);
    expect(isEncryptedFile(new Uint8Array([0x50, 0x4b, 3, 4]))).toBe(false);
  });

  it('avalia a força da senha', () => {
    expect(passwordStrength('123').score).toBeLessThanOrEqual(1);
    expect(passwordStrength('céu de estrelas sobre a casa azul 2026').score).toBeGreaterThanOrEqual(3);
  });
});
