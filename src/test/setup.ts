/**
 * Ambiente dos testes unitários (Vitest + jsdom):
 *  - IndexedDB em memória (fake-indexeddb);
 *  - Web Crypto do Node (o jsdom não implementa crypto.subtle);
 *  - Blob/File do Node, que implementam arrayBuffer() e text().
 */
import 'fake-indexeddb/auto';
import { webcrypto } from 'node:crypto';
import { Blob as NodeBlob, File as NodeFile } from 'node:buffer';

if (!globalThis.crypto?.subtle) {
  Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
}
if (typeof Blob === 'undefined' || typeof Blob.prototype.arrayBuffer !== 'function') {
  Object.defineProperty(globalThis, 'Blob', { value: NodeBlob, configurable: true });
}
if (typeof File === 'undefined' || typeof File.prototype.arrayBuffer !== 'function') {
  Object.defineProperty(globalThis, 'File', { value: NodeFile, configurable: true });
}
