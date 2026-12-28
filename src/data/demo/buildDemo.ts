import { DEFAULT_CATEGORIES } from '@/domain/categories';
import {
  DATA_FORMAT,
  SCHEMA_VERSION,
  datasetSchema,
  type Dataset,
  type GrowthMeasurement,
  type Letter,
  type MediaRef,
  type MemoryEvent,
  type Person,
  type SkillLink,
  type Story,
  type Word,
} from '@/domain/schema';
import { addDays, addMonths, addYears, diffDays } from '@/lib/dates';
import { DEMO_EVENTS, DEMO_PLACES, DEMO_TRACKS, type DemoMedia } from './demoEvents';
import type { ArtScene } from './artwork';

/**
 * Monta o conjunto de dados FICTÍCIO de demonstração.
 * A data de nascimento fictícia é calculada para que o perfil tenha ~22 meses
 * no dia em que a demonstração é carregada.
 */

export interface DemoBlobSpec {
  blobId: string;
  kind: 'art' | 'audio';
  scene?: ArtScene;
  seed?: number;
  width?: number;
  height?: number;
  melody?: string;
}

export const DEMO_PEOPLE: Array<Omit<Person, 'createdAt' | 'updatedAt' | 'deletedAt' | 'avatarBlobId'>> = [
  { id: 'mae', name: 'Helena', relation: 'mae', nickname: 'Mamãe', color: '#DF9678', birthday: '03-18', notes: 'Personagem fictícia da demonstração.', order: 0, isDemo: true },
  { id: 'pai', name: 'Rafael', relation: 'pai', nickname: 'Papai', color: '#7FA7C9', birthday: '07-02', notes: 'Personagem fictício da demonstração.', order: 1, isDemo: true },
  { id: 'avo-cida', name: 'Cida', relation: 'avo-materna', nickname: 'Vovó Cida', color: '#B8A6D9', birthday: '11-09', notes: '', order: 2, isDemo: true },
  { id: 'avo-antonio', name: 'Antônio', relation: 'avo-materno', nickname: 'Vovô Tonho', color: '#A8C5AD', birthday: '01-21', notes: '', order: 3, isDemo: true },
  { id: 'avo-lourdes', name: 'Lourdes', relation: 'avo-paterna', nickname: 'Vovó Lu', color: '#E5B5B5', birthday: '05-30', notes: '', order: 4, isDemo: true },
  { id: 'tia-marina', name: 'Marina', relation: 'tio', nickname: 'Tia Nina', color: '#F2CE78', birthday: '09-14', notes: '', order: 5, isDemo: true },
  { id: 'theo', name: 'Theo', relation: 'primo', nickname: 'Primo Theo', color: '#9FB0E0', birthday: '02-26', notes: '', order: 6, isDemo: true },
  { id: 'dinda-julia', name: 'Júlia', relation: 'padrinho', nickname: 'Dinda', color: '#EFC4CF', birthday: '12-03', notes: '', order: 7, isDemo: true },
  { id: 'prof-lia', name: 'Professora Lia', relation: 'escola', nickname: null, color: '#8FC1B5', birthday: null, notes: '', order: 8, isDemo: true },
  { id: 'pipoca', name: 'Pipoca', relation: 'pet', nickname: 'O cachorro', color: '#D9C3A0', birthday: '04-10', notes: 'Um vira-lata caramelo fictício.', order: 9, isDemo: true },
];

interface WordDef {
  word: string;
  pron: string;
  kind: Word['kind'];
  conf: Word['confirmation'];
  attempt: number | null;
  confirmed: number | null;
  meaning?: string;
  context?: string;
  to?: string[];
  funny?: boolean;
  audio?: boolean;
  event?: string;
}

const DEMO_WORDS: WordDef[] = [
  {
    word: 'aaa, ôôô',
    pron: 'aaa / ôôô',
    kind: 'vocalizacao',
    conf: 'confirmada',
    attempt: 64,
    confirmed: 64,
    context: 'Arrulhos conversando com a mãe.',
    to: ['mae'],
    event: 'arrulhos',
  },
  { word: 'ba-ba-ba', pron: 'ba-ba-ba', kind: 'balbucio', conf: 'confirmada', attempt: 165, confirmed: 165, context: 'Balbucio repetido de manhã.', event: 'babaga' },
  { word: 'mamama', pron: 'mamama', kind: 'balbucio', conf: 'confirmada', attempt: 235, confirmed: 235, to: ['mae'], event: 'mamama' },
  {
    word: 'mamãe',
    pron: 'mamã',
    kind: 'palavra',
    conf: 'confirmada',
    attempt: 300,
    confirmed: 325,
    meaning: 'A mãe',
    context: 'Olhando para a mãe, com intenção.',
    to: ['mae'],
    audio: true,
    event: 'mama',
  },
  {
    word: 'papai',
    pron: 'papá',
    kind: 'palavra',
    conf: 'confirmada',
    attempt: 330,
    confirmed: 380,
    meaning: 'O pai',
    context: 'Quando o pai chegou do trabalho.',
    to: ['pai'],
    event: 'papa',
  },
  { word: 'au-au', pron: 'au-au', kind: 'imitacao', conf: 'confirmada', attempt: 350, confirmed: 358, meaning: 'Cachorro / Pipoca', to: ['pipoca'], event: 'au-au' },
  { word: 'tchau', pron: 'tau', kind: 'palavra', conf: 'confirmada', attempt: 330, confirmed: 400, meaning: 'Despedida', context: 'Junto com o gesto de abanar a mão.' },
  { word: 'água', pron: 'aba', kind: 'palavra', conf: 'confirmada', attempt: 390, confirmed: 418, meaning: 'Água ou qualquer bebida', event: 'agua' },
  { word: 'vovó', pron: 'vó', kind: 'palavra', conf: 'confirmada', attempt: 400, confirmed: 430, to: ['avo-cida', 'avo-lourdes'] },
  { word: 'Pipoca', pron: 'Pipó', kind: 'palavra', conf: 'confirmada', attempt: 420, confirmed: 445, meaning: 'O cachorro', to: ['pipoca'], funny: true },
  { word: 'bola', pron: 'bó', kind: 'palavra', conf: 'confirmada', attempt: 430, confirmed: 452 },
  { word: 'não', pron: 'nã', kind: 'palavra', conf: 'confirmada', attempt: 420, confirmed: 460, context: 'Com o gesto de balançar a cabeça.' },
  { word: 'mais', pron: 'mais', kind: 'palavra', conf: 'confirmada', attempt: 460, confirmed: 475 },
  { word: 'acabou', pron: 'cabô', kind: 'expressao', conf: 'confirmada', attempt: 480, confirmed: 495, meaning: 'Terminou', context: 'Mostrando as mãos vazias.', event: 'acabou' },
  { word: 'leite', pron: 'tête', kind: 'palavra', conf: 'confirmada', attempt: 470, confirmed: 488, funny: true },
  { word: 'banho', pron: 'bãe', kind: 'palavra', conf: 'provavel', attempt: 480, confirmed: null },
  { word: 'pão', pron: 'pã', kind: 'palavra', conf: 'confirmada', attempt: 490, confirmed: 505 },
  { word: 'carro', pron: 'cá', kind: 'palavra', conf: 'confirmada', attempt: 495, confirmed: 515 },
  { word: 'lua', pron: 'ua', kind: 'palavra', conf: 'confirmada', attempt: 500, confirmed: 520, context: 'Apontando para o céu à noite.' },
  { word: 'mais água', pron: 'mais aba', kind: 'frase', conf: 'confirmada', attempt: 528, confirmed: 528, event: 'mais-agua' },
  { word: 'cadê', pron: 'cadê', kind: 'expressao', conf: 'confirmada', attempt: 520, confirmed: 534 },
  { word: 'olha', pron: 'ó!', kind: 'expressao', conf: 'confirmada', attempt: 530, confirmed: 540 },
  { word: 'sapato', pron: 'pato', kind: 'palavra', conf: 'confirmada', attempt: 540, confirmed: 556, funny: true, context: 'Todo mundo acha que ele está falando do pato.' },
  { word: 'estrela', pron: 'tela', kind: 'tentativa', conf: 'provavel', attempt: 560, confirmed: null },
  { word: 'nenê', pron: 'nenê', kind: 'palavra', conf: 'confirmada', attempt: 550, confirmed: 566 },
  { word: 'dá', pron: 'dá', kind: 'palavra', conf: 'confirmada', attempt: 560, confirmed: 572 },
  { word: 'obrigado', pron: 'bigado', kind: 'palavra', conf: 'confirmada', attempt: 585, confirmed: 598, event: 'bigado' },
  { word: 'colo', pron: 'cólo', kind: 'palavra', conf: 'confirmada', attempt: 600, confirmed: 622, event: 'colo' },
  { word: 'de novo', pron: 'dinovo', kind: 'expressao', conf: 'confirmada', attempt: 610, confirmed: 625, funny: true },
  { word: 'Theo', pron: 'Téio', kind: 'palavra', conf: 'confirmada', attempt: 612, confirmed: 618, to: ['theo'] },
  { word: 'papai foi trabalhar', pron: 'papai foi babaiá', kind: 'frase', conf: 'confirmada', attempt: 637, confirmed: 637, event: 'frase-3', funny: true },
  { word: 'gato', pron: 'gatô', kind: 'palavra', conf: 'confirmada', attempt: 640, confirmed: 652 },
  { word: 'um, dois, três', pron: 'um, doi, tê', kind: 'expressao', conf: 'provavel', attempt: 664, confirmed: null, event: 'conta' },
  { word: 'quero colo', pron: 'qué cólo', kind: 'frase', conf: 'provavel', attempt: 655, confirmed: null },
  { word: 'girafa', pron: 'fafa', kind: 'tentativa', conf: 'incerta', attempt: 462, confirmed: null, funny: true },
  { word: 'banana', pron: 'nana', kind: 'palavra', conf: 'confirmada', attempt: 470, confirmed: 500 },
];

const DEMO_GROWTH: Array<[number, number, number | null, number | null, 'deitado' | 'em-pe', GrowthMeasurement['kind'], string]> = [
  [0, 3.35, 49.9, 34.5, 'deitado', 'consulta', 'Medidas do nascimento.'],
  [15, 3.62, 51.2, 35.6, 'deitado', 'consulta', ''],
  [32, 4.45, 54.6, 37.3, 'deitado', 'consulta', ''],
  [61, 5.62, 58.4, 39.1, 'deitado', 'consulta', ''],
  [122, 7.05, 63.8, 41.6, 'deitado', 'consulta', ''],
  [183, 7.92, 67.6, 43.3, 'deitado', 'consulta', 'Início da introdução alimentar.'],
  [274, 8.86, 72.1, 44.9, 'deitado', 'consulta', ''],
  [366, 9.61, 75.6, 46.0, 'deitado', 'consulta', 'Consulta de 1 ano.'],
  [457, 10.28, 79.3, 46.8, 'deitado', 'consulta', ''],
  [500, 10.5, null, null, 'em-pe', 'casa', 'Pesado na balança de casa.'],
  [548, 10.92, 82.1, 47.4, 'deitado', 'consulta', ''],
  [640, 11.43, 85.2, 47.9, 'deitado', 'consulta', ''],
];

const DEMO_STORIES: Array<{ age: number | null; kind: Story['kind']; title: string; text: string; context: string; people?: string[]; tags?: string[] }> = [
  {
    age: 445,
    kind: 'frase',
    title: 'Pipó!',
    text: '“Pipó, vem!” — e o cachorro veio.',
    context: 'Primeira vez que chamou o Pipoca pelo nome (do jeito dele).',
    people: ['pipoca'],
  },
  {
    age: 520,
    kind: 'historia',
    title: 'Tchau, geladeira',
    text: 'Ao sair da cozinha, abanou a mão e disse “tau” para a geladeira. Depois para o micro-ondas.',
    context: 'Fase de dar tchau para tudo.',
  },
  {
    age: 330,
    kind: 'curiosidade',
    title: 'O liquidificador dançante',
    text: 'Toda vez que o liquidificador liga, ele começa a dançar balançando o corpo.',
    context: 'Ninguém sabe explicar.',
    tags: ['dança'],
  },
  { age: 556, kind: 'frase', title: 'Pato ou sapato?', text: '“Pato!” — apontando para o próprio pé.', context: 'Era o sapato novo.', tags: ['palavras'] },
  {
    age: 600,
    kind: 'historia',
    title: 'O chef',
    text: 'Colocou a colher na panela vazia, assoprou e ofereceu para o pai: “qué?”.',
    context: 'Brincadeira de cozinhar.',
    people: ['pai'],
  },
  {
    age: 625,
    kind: 'frase',
    title: 'De novo!',
    text: '“Dinovo! Dinovo!” — depois de cada descida no escorregador, por quarenta minutos.',
    context: 'No parque.',
    tags: ['parque'],
  },
  { age: 488, kind: 'curiosidade', title: 'Tête', text: 'Chama leite de “tête” e fica bravo se alguém corrige.', context: 'A família inteira passou a dizer “tête”.' },
  { age: 637, kind: 'frase', title: 'Babaiá', text: '“Papai foi babaiá.”', context: 'Explicando para a vovó onde o pai estava.', people: ['avo-cida'] },
  {
    age: 462,
    kind: 'historia',
    title: 'A girafa “fafa”',
    text: 'No zoológico, chamou a girafa de “fafa” e mandou beijo para ela.',
    context: 'Primeira visita ao zoológico.',
    people: ['mae', 'pai'],
  },
  {
    age: null,
    kind: 'curiosidade',
    title: 'O sono de avião',
    text: 'Só dorme profundamente com o barulho do secador de cabelo ligado ao fundo.',
    context: 'Truque descoberto pela tia Marina.',
    people: ['tia-marina'],
  },
];

const DEMO_LETTERS: Array<Omit<Letter, 'createdAt' | 'updatedAt' | 'deletedAt' | 'isDemo' | 'writtenAt'> & { writtenAge: number }> = [
  {
    id: 'carta-mae-18',
    title: 'Para quando você fizer 18 anos',
    body: 'Querido filho,\n\nHoje você dormiu no meu colo enquanto eu escrevia esta carta. Não sei quem você será aos 18 anos, mas sei que cada primeira vez sua foi também uma primeira vez minha.\n\nQue você continue curioso, gentil e corajoso para descer todos os escorregadores da vida.\n\nCom todo o amor do universo,\nMamãe (personagem fictícia de demonstração)',
    author: 'Helena (mãe)',
    authorPersonId: 'mae',
    deliverAt: null,
    deliverAtAge: { years: 18, months: 0 },
    sealed: true,
    writtenAge: 365,
  },
  {
    id: 'carta-pai-10',
    title: 'Quando você tiver 10 anos',
    body: 'Oi, campeão!\n\nAos 10 anos você provavelmente vai achar engraçado saber que chamava leite de “tête”. Guarde esse jeito de inventar palavras: o mundo precisa de gente que inventa.\n\nUm abraço apertado,\nPapai (personagem fictício de demonstração)',
    author: 'Rafael (pai)',
    authorPersonId: 'pai',
    deliverAt: null,
    deliverAtAge: { years: 10, months: 0 },
    sealed: true,
    writtenAge: 500,
  },
  {
    id: 'carta-vovo',
    title: 'Da vovó, para o seu primeiro dia de aula de verdade',
    body: 'Meu neto querido,\n\nA vovó vai estar na porta da escola com o coração na mão. Leve a merenda, a coragem e o sorriso.\n\nBeijos com cheiro de bolo,\nVovó Cida (personagem fictícia de demonstração)',
    author: 'Cida (avó)',
    authorPersonId: 'avo-cida',
    deliverAt: null,
    deliverAtAge: { years: 6, months: 0 },
    sealed: false,
    writtenAge: 432,
  },
];

let blobCounter = 0;

function mediaFromDef(def: DemoMedia, date: string | null, blobs: DemoBlobSpec[], seedBase: number): MediaRef {
  blobCounter++;
  const id = `demo-media-${blobCounter}`;
  if (def.type === 'video') {
    return {
      id,
      type: 'video',
      blobId: null,
      url: `demo/${def.video ?? 'demo-ceu.mp4'}`,
      mime: 'video/mp4',
      name: def.video ?? 'demo-ceu.mp4',
      caption: def.caption ?? '',
      width: 480,
      height: 360,
      durationSec: 5,
      size: null,
      takenAt: date,
      people: def.people ?? [],
      isCover: false,
      isDemo: true,
    };
  }
  if (def.type === 'audio') {
    const blobId = `demo-blob-${blobCounter}`;
    blobs.push({ blobId, kind: 'audio', melody: def.melody ?? 'palavra' });
    return {
      id,
      type: 'audio',
      blobId,
      url: null,
      mime: 'audio/wav',
      name: `${def.melody ?? 'audio'}.wav`,
      caption: def.caption ?? '',
      width: null,
      height: null,
      durationSec: null,
      size: null,
      takenAt: date,
      people: def.people ?? [],
      isCover: false,
      isDemo: true,
    };
  }
  const [rw, rh] = def.ratio ?? [4, 3];
  const width = 1200;
  const height = Math.round((width * rh) / rw);
  const blobId = `demo-blob-${blobCounter}`;
  blobs.push({ blobId, kind: 'art', scene: def.scene ?? 'sky', seed: seedBase + blobCounter * 17, width, height });
  return {
    id,
    type: 'photo',
    blobId,
    url: null,
    mime: 'image/svg+xml',
    name: `ilustracao-${blobCounter}.svg`,
    caption: def.caption ?? 'Ilustração de demonstração',
    width,
    height,
    durationSec: null,
    size: null,
    takenAt: date,
    people: def.people ?? [],
    isCover: false,
    isDemo: true,
  };
}

export function demoBirthDate(today: string): string {
  return addDays(addMonths(today, -22), -6);
}

export function buildDemoDataset(today: string): { dataset: Dataset; blobs: DemoBlobSpec[] } {
  blobCounter = 0;
  const birthDate = demoBirthDate(today);
  const createdAt = new Date().toISOString();
  const blobs: DemoBlobSpec[] = [];
  const keyToId = new Map<string, string>();
  DEMO_EVENTS.forEach((def, index) => keyToId.set(def.key, `demo-${String(index + 1).padStart(3, '0')}-${def.key}`));

  const oneYearAgo = addYears(today, -1);
  const events: MemoryEvent[] = DEMO_EVENTS.map((def, index) => {
    let date: string | null = def.age === null ? null : addDays(birthDate, def.age);
    if (def.oneYearAgo) date = oneYearAgo;
    if (def.precision === 'unknown' && def.age === null) date = null;
    const precision = def.precision ?? 'exact';
    const place = def.place ? DEMO_PLACES[def.place] : null;
    const media = (def.media ?? []).map((m) => mediaFromDef(m, date, blobs, index * 31));
    if (media[0] && (media[0].type === 'photo' || media[0].type === 'video')) media[0].isCover = true;
    return {
      id: keyToId.get(def.key)!,
      date,
      datePrecision: precision,
      dateEnd: precision === 'range' && date ? addDays(date, def.rangeDays ?? 2) : null,
      title: def.title,
      shortDescription: def.short,
      description: def.description ?? def.short,
      categories: def.cats,
      primaryCategory: def.cats[0],
      subcategories: def.sub ?? [],
      tags: def.tags ?? [],
      people: def.people ?? [],
      location: place ? { ...place } : null,
      importance: def.importance ?? 3,
      isFirstTime: def.first ?? false,
      isFavorite: def.fav ?? false,
      achievementPhrase: def.phrase ?? null,
      media,
      relatedEvents: (def.related ?? []).map((k) => keyToId.get(k)!).filter(Boolean),
      parentNotes: def.parentNotes ?? '',
      developmentNotes: def.devNotes ?? '',
      originalReport: def.report ?? '',
      source: def.source ?? 'Demonstração',
      sourceType: def.sourceType ?? 'observacao-direta',
      recordedBy: def.by ?? null,
      visibility: 'private',
      comments: def.key === 'passos' ? [{ id: 'demo-c1', author: 'Vovó Cida', personId: 'avo-cida', text: 'Eu chorei vendo o vídeo! (comentário fictício)', createdAt }] : [],
      history: [{ at: createdAt, action: 'created', fields: [], note: 'Dado fictício de demonstração' }],
      isDemo: true,
      deletedAt: null,
      createdAt,
      updatedAt: createdAt,
    } satisfies MemoryEvent;
  });

  // Ligações da trilha principal também aparecem como "memórias relacionadas".
  const skillLinks: SkillLink[] = [];
  const seen = new Set<string>();
  for (const { track, chain } of DEMO_TRACKS) {
    for (let i = 0; i < chain.length - 1; i++) {
      const from = keyToId.get(chain[i]);
      const to = keyToId.get(chain[i + 1]);
      if (!from || !to) continue;
      const linkId = `demo-link-${chain[i]}-${chain[i + 1]}`;
      if (seen.has(linkId)) continue;
      seen.add(linkId);
      skillLinks.push({ id: linkId, fromEventId: from, toEventId: to, track, note: '', isDemo: true });
    }
  }
  const byId = new Map(events.map((e) => [e.id, e]));
  for (const link of skillLinks) {
    const from = byId.get(link.fromEventId);
    if (from && !from.relatedEvents.includes(link.toEventId)) from.relatedEvents.push(link.toEventId);
  }

  const people: Person[] = DEMO_PEOPLE.map((p) => ({ ...p, avatarBlobId: null, deletedAt: null, createdAt, updatedAt: createdAt }));

  const words: Word[] = DEMO_WORDS.map((w, i) => {
    const media: MediaRef[] = [];
    if (w.audio) {
      const blobId = `demo-word-audio-${i}`;
      blobs.push({ blobId, kind: 'audio', melody: 'palavra' });
      media.push({
        id: `demo-word-media-${i}`,
        type: 'audio',
        blobId,
        url: null,
        mime: 'audio/wav',
        name: 'palavra.wav',
        caption: 'Áudio sintetizado de demonstração',
        width: null,
        height: null,
        durationSec: null,
        size: null,
        takenAt: null,
        people: [],
        isCover: false,
        isDemo: true,
      });
    }
    return {
      id: `demo-word-${String(i + 1).padStart(2, '0')}`,
      word: w.word,
      pronunciation: w.pron,
      kind: w.kind,
      confirmation: w.conf,
      firstAttemptDate: w.attempt === null ? null : addDays(birthDate, w.attempt),
      firstConfirmedDate: w.confirmed === null ? null : addDays(birthDate, w.confirmed),
      recordedDate: null,
      meaning: w.meaning ?? '',
      context: w.context ?? '',
      saidTo: w.to ?? [],
      media,
      notes: '',
      isFunny: w.funny ?? false,
      eventId: w.event ? (keyToId.get(w.event) ?? null) : null,
      tags: [],
      isDemo: true,
      deletedAt: null,
      createdAt,
      updatedAt: createdAt,
    };
  });

  const growth: GrowthMeasurement[] = DEMO_GROWTH.map(([age, w, l, h, method, kind, notes], i) => ({
    id: `demo-growth-${String(i + 1).padStart(2, '0')}`,
    date: addDays(birthDate, age),
    weightKg: w,
    lengthCm: l ?? null,
    headCm: h ?? null,
    measurementMethod: l ? method : null,
    kind,
    professional: kind === 'consulta' ? 'Pediatra (fictícia)' : null,
    place: kind === 'consulta' ? DEMO_PLACES.pediatra.name : 'Casa',
    notes,
    eventId: null,
    isDemo: true,
    deletedAt: null,
    createdAt,
    updatedAt: createdAt,
  }));

  const stories: Story[] = DEMO_STORIES.map((s, i) => ({
    id: `demo-story-${i + 1}`,
    date: s.age === null ? null : addDays(birthDate, s.age),
    kind: s.kind,
    title: s.title,
    text: s.text,
    context: s.context,
    people: s.people ?? [],
    tags: s.tags ?? [],
    eventId: null,
    isDemo: true,
    deletedAt: null,
    createdAt,
    updatedAt: createdAt,
  }));

  const letters: Letter[] = DEMO_LETTERS.map(({ writtenAge, ...l }) => ({
    ...l,
    writtenAt: addDays(birthDate, writtenAge),
    isDemo: true,
    deletedAt: null,
    createdAt,
    updatedAt: createdAt,
  }));

  const heroBlobId = 'demo-hero';
  blobs.push({ blobId: heroBlobId, kind: 'art', scene: 'portrait', seed: 7, width: 1000, height: 1250 });

  const dataset = datasetSchema.parse({
    format: DATA_FORMAT,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: null,
    isDemo: true,
    profile: {
      id: 'profile',
      displayName: 'Vicente',
      fullName: 'Vicente Estrela de Exemplo',
      birthDate,
      birthTime: '06:12',
      birthPlace: 'Cidade fictícia',
      sex: 'male',
      heroBlobId,
      coverQuote: 'Cada primeira vez é uma estrela nova no céu da nossa família.',
      bookTitle: 'A história das minhas primeiras vezes',
      isFictional: true,
      updatedAt: createdAt,
    },
    categories: DEFAULT_CATEGORIES,
    people,
    events,
    words,
    growth,
    letters,
    stories,
    skillLinks,
    savedFilters: [],
  });
  return { dataset, blobs };
}

/** Idade (em dias) da criança fictícia no dia de hoje — útil para testes. */
export function demoAgeToday(today: string): number {
  return diffDays(demoBirthDate(today), today);
}
