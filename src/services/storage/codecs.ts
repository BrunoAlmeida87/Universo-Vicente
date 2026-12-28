import { decryptBytes, decryptJSON, encryptBytes, encryptJSON } from '@/services/crypto/crypto';
import type { RecordCodec, StoredRecordBody } from './types';

/** Sem criptografia — usado apenas no espaço de demonstração. */
export const plainCodec: RecordCodec = {
  encrypted: false,
  async encode(value) {
    return { v: value };
  },
  async decode<T>(stored: StoredRecordBody) {
    if ('v' in stored) return stored.v as T;
    throw new Error('Registro criptografado em espaço sem chave.');
  },
  async encodeBytes(data) {
    return { bytes: data };
  },
  async decodeBytes(stored) {
    if ('bytes' in stored) return stored.bytes;
    throw new Error('Arquivo criptografado em espaço sem chave.');
  },
};

/** AES-GCM com a chave de dados do cofre. */
export function aesCodec(key: CryptoKey): RecordCodec {
  return {
    encrypted: true,
    async encode(value) {
      return encryptJSON(key, value);
    },
    async decode<T>(stored: StoredRecordBody) {
      if ('iv' in stored) return decryptJSON<T>(key, stored);
      throw new Error('Registro sem criptografia encontrado no cofre.');
    },
    async encodeBytes(data) {
      return encryptBytes(key, data);
    },
    async decodeBytes(stored) {
      if ('iv' in stored) return decryptBytes(key, stored);
      throw new Error('Arquivo sem criptografia encontrado no cofre.');
    },
  };
}
