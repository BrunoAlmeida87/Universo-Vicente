/**
 * Verificação "sem perdas" de uma importação na estrutura de marcos: compara,
 * campo a campo, o arquivo de origem com o que o aplicativo leu (ou gravou).
 *
 * Usada pelo teste com o arquivo fictício e, localmente, pelo teste opcional com
 * um arquivo privado (UV_PRIVATE_FIXTURE). Não contém nenhum dado.
 */
import { mapWordKind } from '@/services/importAdapters';
import { ageAt } from '@/lib/age';
import type { Dataset } from '@/domain/schema';

type Obj = Record<string, unknown>;

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

export interface VerificationReport {
  problems: string[];
  counts: { events: number; people: number; measurements: number; vocabulary: number; eventFieldsCompared: number; agesComputed: number; datedEvents: number };
}

export function verifyMilestoneImport(raw: Obj, ds: Dataset): VerificationReport {
  const problems: string[] = [];
  const rawEvents = (Array.isArray(raw.events) ? raw.events : []) as Obj[];
  const byId = new Map(ds.events.map((e) => [e.id, e as unknown as Obj]));
  let compared = 0;

  if (ds.events.length !== rawEvents.length) problems.push(`acontecimentos: ${rawEvents.length} no arquivo, ${ds.events.length} importados`);
  if (new Set(ds.events.map((e) => e.id)).size !== ds.events.length) problems.push('há identificadores de acontecimento repetidos');
  for (const re of rawEvents) {
    const id = String(re.id);
    const got = byId.get(id);
    if (!got) {
      problems.push(`acontecimento ${id} ausente`);
      continue;
    }
    for (const [key, value] of Object.entries(re)) {
      compared++;
      if (!(key in got)) problems.push(`${id}.${key}: campo não existe no aplicativo`);
      else if (!same(got[key], value)) problems.push(`${id}.${key}: valor diferente após a importação`);
    }
  }

  // Perfil
  const rp = (raw.profile ?? {}) as Obj;
  if (rp.birthDate !== undefined && ds.profile?.birthDate !== (rp.birthDate ?? null)) problems.push('perfil.birthDate diferente');
  if (typeof rp.name === 'string' && ds.profile?.displayName !== rp.name.trim()) problems.push('perfil.name diferente');

  // Pessoas (mapa id → nome)
  const rawPeople = raw.people && typeof raw.people === 'object' && !Array.isArray(raw.people) ? Object.entries(raw.people as Obj) : [];
  for (const [id, name] of rawPeople) {
    const p = ds.people.find((x) => x.id === id);
    if (!p) problems.push(`pessoa ${id} ausente`);
    else if (typeof name === 'string' && p.name !== name) problems.push(`pessoa ${id}: nome diferente`);
  }
  for (const e of ds.events) for (const pid of e.people) if (!ds.people.some((p) => p.id === pid)) problems.push(`${e.id}: pessoa ${pid} sem cadastro`);

  // Medições
  const rawMeasurements = (Array.isArray(raw.measurements) ? raw.measurements : []) as Obj[];
  if (ds.growth.length !== rawMeasurements.length) problems.push(`medições: ${rawMeasurements.length} no arquivo, ${ds.growth.length} importadas`);
  rawMeasurements.forEach((m, i) => {
    const g = ds.growth.find((x) => x.eventId === (m.eventId ?? null) && x.date === m.date);
    if (!g) return problems.push(`medição ${i + 1} ausente`);
    if (!same(g.weightKg, m.weightKg)) problems.push(`medição ${i + 1}: peso diferente`);
    if (!same(g.lengthCm, m.heightCm ?? m.lengthCm)) problems.push(`medição ${i + 1}: comprimento diferente`);
    if (!same(g.headCm, m.headCircumferenceCm ?? m.headCm)) problems.push(`medição ${i + 1}: perímetro cefálico diferente`);
  });

  // Vocabulário
  const rawWords = (Array.isArray(raw.vocabulary) ? raw.vocabulary : []) as Obj[];
  if (ds.words.length !== rawWords.length) problems.push(`vocabulário: ${rawWords.length} no arquivo, ${ds.words.length} importados`);
  const pool = [...ds.words];
  rawWords.forEach((v, i) => {
    const { kind, original, exact } = mapWordKind(v.type);
    // A ordem de leitura do cofre não é a do arquivo: entre registros com o mesmo texto e memória, usa o compatível.
    const candidates = pool.map((w, idx) => ({ w, idx })).filter(({ w }) => w.eventId === (v.eventId ?? null) && w.word === v.text);
    const best = candidates.find(({ w }) => w.kind === kind && (!original || exact || w.tags.includes(original))) ?? candidates[0];
    if (!best) return problems.push(`registro de linguagem ${i + 1} ausente`);
    const [w] = pool.splice(best.idx, 1);
    if (w.kind !== kind) problems.push(`registro de linguagem ${i + 1}: tipo diferente`);
    if (original && !exact && !w.tags.includes(original)) problems.push(`registro de linguagem ${i + 1}: tipo original não preservado`);
    if (w.eventId && !byId.has(w.eventId)) problems.push(`registro de linguagem ${i + 1}: memória vinculada não existe`);
  });

  // Relações entre acontecimentos apontam para acontecimentos que existem.
  for (const e of ds.events) for (const r of e.relatedEvents) if (!byId.has(r)) problems.push(`${e.id}: relação com ${r}, que não existe`);

  // Idade em cada acontecimento datado.
  const birth = ds.profile?.birthDate ?? null;
  const dated = ds.events.filter((e) => e.date);
  let ages = 0;
  if (birth) for (const e of dated) if (ageAt(birth, e.date!)) ages++;
  if (birth && ages !== dated.length) problems.push(`idade calculada em ${ages} de ${dated.length} acontecimentos datados`);

  return {
    problems,
    counts: {
      events: ds.events.length,
      people: ds.people.length,
      measurements: ds.growth.length,
      vocabulary: ds.words.length,
      eventFieldsCompared: compared,
      agesComputed: ages,
      datedEvents: dated.length,
    },
  };
}
