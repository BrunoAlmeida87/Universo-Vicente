import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildJsonSchemas, EXAMPLE_IMPORT } from './jsonSchema';
import { validateDataset } from '@/services/backup';

describe('JSON Schema público', () => {
  it('docs/schema está em dia com os esquemas do código (rode `npm run schema` se falhar)', () => {
    for (const [name, value] of Object.entries(buildJsonSchemas())) {
      const file = JSON.parse(readFileSync(resolve(__dirname, '../../docs/schema', name), 'utf8'));
      expect(file, name).toEqual(JSON.parse(JSON.stringify(value)));
    }
  });

  it('o exemplo de importação é válido e preserva datas nulas e de precisão parcial', () => {
    const { dataset, rejected } = validateDataset(EXAMPLE_IMPORT as unknown as Record<string, unknown>);
    expect(rejected).toEqual([]);
    expect(dataset.events).toHaveLength(4);
    expect(dataset.events.find((e) => e.id === 'ev-exemplo-4')?.date).toBeNull();
    expect(dataset.events.find((e) => e.id === 'ev-exemplo-2')?.datePrecision).toBe('month');
    expect(dataset.words[0].word).toBe('água');
  });
});
