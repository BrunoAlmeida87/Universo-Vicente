/** Fábricas de dados para testes. Todos os dados são fictícios. */
import { eventSchema, personSchema, type MemoryEvent, type Person } from '@/domain/schema';
import { addDays } from '@/lib/dates';
import { seededRandom } from '@/lib/random';

export function makeEvent(partial: Partial<MemoryEvent> & { id: string; title?: string }): MemoryEvent {
  return eventSchema.parse({ title: partial.title ?? `Evento ${partial.id}`, date: '2025-06-01', categories: ['experiencias'], primaryCategory: 'experiencias', ...partial });
}

export function makePerson(id: string, name: string, extra: Partial<Person> = {}): Person {
  return personSchema.parse({ id, name, ...extra });
}

const CATS = [
  'motricidade-ampla',
  'motricidade-fina',
  'linguagem-expressiva',
  'linguagem-receptiva',
  'cognicao',
  'imitacao',
  'comunicacao-gestual',
  'socioemocional',
  'autonomia',
  'musicalidade',
  'alimentacao',
  'saude',
  'experiencias',
  'memorias-afetivas',
];
const WORDS = ['passeio', 'risada', 'banho', 'música', 'balanço', 'papinha', 'soneca', 'livro', 'bola', 'avó', 'praia', 'parque'];

/** Gera N acontecimentos fictícios determinísticos, espalhados por ~5 anos. */
export function generateEvents(n: number, start = '2021-01-01', seed = 7): MemoryEvent[] {
  const rnd = seededRandom(seed);
  const out: MemoryEvent[] = [];
  for (let i = 0; i < n; i++) {
    const c1 = CATS[Math.floor(rnd() * CATS.length)];
    const c2 = CATS[Math.floor(rnd() * CATS.length)];
    const w = WORDS[Math.floor(rnd() * WORDS.length)];
    const undated = rnd() < 0.01;
    out.push(
      eventSchema.parse({
        id: `perf-${String(i).padStart(5, '0')}`,
        title: `Registro ${i}: ${w}`,
        shortDescription: `Um momento com ${w} número ${i}`,
        date: undated ? null : addDays(start, Math.floor(rnd() * 1800)),
        datePrecision: undated ? 'unknown' : 'exact',
        categories: c1 === c2 ? [c1] : [c1, c2],
        primaryCategory: c1,
        tags: [w],
        people: rnd() < 0.5 ? ['p-a'] : rnd() < 0.5 ? ['p-b', 'p-a'] : [],
        importance: 1 + Math.floor(rnd() * 5),
        isFirstTime: rnd() < 0.2,
        isFavorite: rnd() < 0.1,
        media: rnd() < 0.3 ? [{ id: `m-${i}`, type: 'photo', blobId: `b-${i}` }] : [],
      }),
    );
  }
  return out;
}
