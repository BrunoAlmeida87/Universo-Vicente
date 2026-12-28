function randomPart(length = 6): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  const alphabet = '0123456789abcdefghijklmnopqrstuvwxyz';
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

export function newId(prefix: string): string {
  return `${prefix}-${randomPart(10)}`;
}

/** Identificador legível para acontecimentos: ev-20261129-k3f9a2 */
export function newEventId(date: string | null): string {
  const stamp = date ? date.replaceAll('-', '') : 'semdata';
  return `ev-${stamp}-${randomPart(6)}`;
}

export function nowISO(): string {
  return new Date().toISOString();
}
