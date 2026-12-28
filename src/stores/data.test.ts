import { describe, expect, it } from 'vitest';
import { useData } from './data';
import { makeEvent } from '@/test/factories';
import { emptyDataset, wordSchema } from '@/domain/schema';

describe('store de dados', () => {
  it('ao corrigir a data de uma memória, as palavras registradas a partir dela acompanham', async () => {
    const ds = emptyDataset();
    ds.events = [makeEvent({ id: 'ev-a', date: '2025-02-10' })];
    ds.words = [
      wordSchema.parse({ id: 'w1', word: 'aaa', eventId: 'ev-a', recordedDate: '2025-02-10' }),
      wordSchema.parse({ id: 'w2', word: 'bbb', eventId: 'ev-a', recordedDate: '2025-01-01' }),
      wordSchema.parse({ id: 'w3', word: 'ccc', eventId: null, recordedDate: '2025-02-10' }),
    ];
    useData.getState().hydrate(ds, true);
    await useData.getState().saveEvent({ ...useData.getState().events[0], date: '2025-02-12' });
    const words = new Map(useData.getState().words.map((w) => [w.id, w]));
    expect(words.get('w1')!.recordedDate).toBe('2025-02-12');
    // Data própria diferente da memória, ou palavra sem vínculo: não muda.
    expect(words.get('w2')!.recordedDate).toBe('2025-01-01');
    expect(words.get('w3')!.recordedDate).toBe('2025-02-10');
  });
});
