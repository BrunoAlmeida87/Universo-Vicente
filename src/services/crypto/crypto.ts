/**
 * Criptografia com a Web Crypto API (nativa do navegador).
 *
 * - Derivação de chave: PBKDF2-SHA-256 com 600.000 iterações e sal aleatório de 16 bytes.
 * - Cifra: AES-GCM 256 bits com IV aleatório de 12 bytes por registro (autenticada).
 * - Chave de dados (DEK) aleatória, "embrulhada" pela chave derivada da senha (KEK).
 *   Trocar a senha só re-embrulha a DEK, sem recriptografar todos os dados.
 *
 * Nenhuma senha ou chave é enviada para fora do dispositivo.
 */

export const PBKDF2_ITERATIONS = 600_000;
const enc = new TextEncoder();
const dec = new TextDecoder();

function subtle(): SubtleCrypto {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Criptografia indisponível: abra o aplicativo em HTTPS ou localhost em um navegador atualizado.');
  }
  return globalThis.crypto.subtle;
}

export function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(new ArrayBuffer(length));
  crypto.getRandomValues(bytes);
  return bytes;
}

export function toBase64(bytes: Uint8Array | ArrayBuffer): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < arr.length; i += chunk) binary += String.fromCharCode(...arr.subarray(i, i + chunk));
  return btoa(binary);
}

export function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value);
  const out = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

export async function deriveKeyFromPassword(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations = PBKDF2_ITERATIONS,
  usages: KeyUsage[] = ['wrapKey', 'unwrapKey'],
): Promise<CryptoKey> {
  const material = await subtle().importKey('raw', enc.encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return subtle().deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    usages,
  );
}

export async function generateDataKey(): Promise<CryptoKey> {
  return subtle().generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
}

export async function wrapDataKey(dataKey: CryptoKey, wrappingKey: CryptoKey): Promise<{ wrapped: string; iv: string }> {
  const iv = randomBytes(12);
  const wrapped = await subtle().wrapKey('raw', dataKey, wrappingKey, { name: 'AES-GCM', iv });
  return { wrapped: toBase64(wrapped), iv: toBase64(iv) };
}

export async function unwrapDataKey(wrapped: string, iv: string, wrappingKey: CryptoKey, extractable = false): Promise<CryptoKey> {
  return subtle().unwrapKey(
    'raw',
    fromBase64(wrapped),
    wrappingKey,
    { name: 'AES-GCM', iv: fromBase64(iv) },
    { name: 'AES-GCM', length: 256 },
    extractable,
    ['encrypt', 'decrypt'],
  );
}

export interface EncryptedPayload {
  iv: string;
  ct: ArrayBuffer;
}

export async function encryptBytes(key: CryptoKey, data: ArrayBuffer | Uint8Array<ArrayBuffer>): Promise<EncryptedPayload> {
  const iv = randomBytes(12);
  const ct = await subtle().encrypt({ name: 'AES-GCM', iv }, key, data);
  return { iv: toBase64(iv), ct };
}

export async function decryptBytes(key: CryptoKey, payload: EncryptedPayload): Promise<ArrayBuffer> {
  return subtle().decrypt({ name: 'AES-GCM', iv: fromBase64(payload.iv) }, key, payload.ct);
}

export async function encryptJSON(key: CryptoKey, value: unknown): Promise<EncryptedPayload> {
  return encryptBytes(key, enc.encode(JSON.stringify(value)));
}

export async function decryptJSON<T>(key: CryptoKey, payload: EncryptedPayload): Promise<T> {
  const plain = await decryptBytes(key, payload);
  return JSON.parse(dec.decode(plain)) as T;
}

/* --------------------------- Arquivos criptografados --------------------------- */

const MAGIC = enc.encode('UVENC1');

export interface EncryptedFileHeader {
  format: 'universo-vicente-encrypted';
  version: 1;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  iv: string;
  createdAt: string;
  contentType: string;
}

/** Empacota bytes em um arquivo protegido por senha: MAGIC | tamanho do cabeçalho | cabeçalho JSON | cifra. */
export async function encryptFile(data: Uint8Array<ArrayBuffer>, password: string, contentType = 'application/zip'): Promise<Uint8Array<ArrayBuffer>> {
  const salt = randomBytes(16);
  const key = await deriveKeyFromPassword(password, salt, PBKDF2_ITERATIONS, ['encrypt', 'decrypt']);
  const iv = randomBytes(12);
  const ct = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv }, key, data));
  const header: EncryptedFileHeader = {
    format: 'universo-vicente-encrypted',
    version: 1,
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    salt: toBase64(salt),
    iv: toBase64(iv),
    createdAt: new Date().toISOString(),
    contentType,
  };
  const headerBytes = enc.encode(JSON.stringify(header));
  const out = new Uint8Array(new ArrayBuffer(MAGIC.length + 4 + headerBytes.length + ct.length));
  out.set(MAGIC, 0);
  new DataView(out.buffer).setUint32(MAGIC.length, headerBytes.length);
  out.set(headerBytes, MAGIC.length + 4);
  out.set(ct, MAGIC.length + 4 + headerBytes.length);
  return out;
}

export function isEncryptedFile(bytes: Uint8Array): boolean {
  if (bytes.length < MAGIC.length + 4) return false;
  return MAGIC.every((b, i) => bytes[i] === b);
}

export function readEncryptedHeader(bytes: Uint8Array): EncryptedFileHeader {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const len = view.getUint32(MAGIC.length);
  return JSON.parse(dec.decode(bytes.subarray(MAGIC.length + 4, MAGIC.length + 4 + len))) as EncryptedFileHeader;
}

export class WrongPasswordError extends Error {
  constructor() {
    super('Senha incorreta ou arquivo corrompido.');
    this.name = 'WrongPasswordError';
  }
}

export async function decryptFile(bytes: Uint8Array, password: string): Promise<{ data: Uint8Array<ArrayBuffer>; header: EncryptedFileHeader }> {
  if (!isEncryptedFile(bytes)) throw new Error('Este arquivo não é um backup criptografado do Universo Vicente.');
  const header = readEncryptedHeader(bytes);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const len = view.getUint32(MAGIC.length);
  const ct = bytes.slice(MAGIC.length + 4 + len);
  const key = await deriveKeyFromPassword(password, fromBase64(header.salt), header.iterations, ['encrypt', 'decrypt']);
  try {
    const plain = await subtle().decrypt({ name: 'AES-GCM', iv: fromBase64(header.iv) }, key, ct);
    return { data: new Uint8Array(plain), header };
  } catch {
    throw new WrongPasswordError();
  }
}

/** Estimativa simples de força de senha (sem dependências externas). */
export function passwordStrength(password: string): { score: 0 | 1 | 2 | 3 | 4; label: string } {
  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score++;
  if (password.length >= 16 && score < 4) score++;
  const s = Math.min(4, score) as 0 | 1 | 2 | 3 | 4;
  return { score: s, label: ['Muito fraca', 'Fraca', 'Razoável', 'Boa', 'Excelente'][s] };
}
