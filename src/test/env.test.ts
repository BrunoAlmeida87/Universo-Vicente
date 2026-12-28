import { describe, expect, it } from 'vitest';

describe('ambiente de testes', () => {
  it('tem Web Crypto, IndexedDB e Blob com arrayBuffer', async () => {
    expect(typeof crypto.subtle.digest).toBe('function');
    expect(typeof indexedDB.open).toBe('function');
    const b = new Blob([new Uint8Array([1, 2, 3])]);
    expect(new Uint8Array(await b.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
  });
  it('usa o fuso de São Paulo', () => {
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe('America/Sao_Paulo');
  });
});
