import { z } from 'zod';
import { isValidISODate } from '@/lib/dates';

/**
 * Modelo de dados do Universo Vicente — versão 1.
 *
 * Os esquemas Zod abaixo são a fonte única de verdade: geram os tipos TypeScript,
 * validam importações e produzem o JSON Schema documentado em docs/schema.
 *
 * Princípios:
 * - Informação ausente é `null` (nunca inventada).
 * - Datas são civis ("AAAA-MM-DD"), sem horário e sem fuso.
 * - Fatos observados (`description`), relatos originais (`originalReport`) e
 *   interpretações sobre desenvolvimento (`developmentNotes`) ficam em campos separados.
 */

export const DATA_FORMAT = 'universo-vicente' as const;
export const SCHEMA_VERSION = 1 as const;

export const isoDate = z
  .string()
  .refine(isValidISODate, { message: 'Use uma data válida no formato AAAA-MM-DD' })
  .meta({ description: 'Data civil no formato AAAA-MM-DD (sem horário).', examples: ['2026-11-29'] });

const isoDateTime = z.string().meta({ description: 'Data e hora ISO 8601 (ex.: 2026-11-29T18:30:00.000Z).' });

const text = (description: string) => z.string().default('').meta({ description });
const nullableText = (description: string) => z.string().nullable().default(null).meta({ description });

export const DATE_PRECISIONS = ['exact', 'approximate', 'month', 'year', 'range', 'unknown'] as const;
export const datePrecisionSchema = z.enum(DATE_PRECISIONS).meta({
  description:
    'Grau de precisão da data: exact (dia exato), approximate (por volta de), month (só o mês), year (só o ano), range (intervalo entre date e dateEnd), unknown (sem data confirmada).',
});

export const MEDIA_TYPES = ['photo', 'video', 'audio', 'document'] as const;
export const mediaTypeSchema = z.enum(MEDIA_TYPES);

export const mediaRefSchema = z
  .object({
    id: z.string().min(1),
    type: mediaTypeSchema,
    blobId: z.string().nullable().default(null).meta({ description: 'Identificador do arquivo armazenado localmente.' }),
    url: z.string().nullable().default(null).meta({ description: 'Endereço externo opcional (ex.: arquivo seu em um serviço privado). Não é baixado automaticamente.' }),
    mime: z.string().nullable().default(null),
    name: z.string().nullable().default(null),
    caption: text('Legenda.'),
    width: z.number().nullable().default(null),
    height: z.number().nullable().default(null),
    durationSec: z.number().nullable().default(null),
    size: z.number().nullable().default(null),
    takenAt: isoDate.nullable().default(null),
    people: z.array(z.string()).default([]),
    isCover: z.boolean().default(false),
    isDemo: z.boolean().default(false),
  })
  .meta({ description: 'Referência a uma fotografia, vídeo, áudio ou documento.' });

export const locationSchema = z
  .object({
    name: z.string().nullable().default(null),
    latitude: z.number().min(-90).max(90).nullable().default(null),
    longitude: z.number().min(-180).max(180).nullable().default(null),
  })
  .meta({ description: 'Local do acontecimento. Coordenadas são opcionais e nunca enviadas a serviços externos.' });

export const commentSchema = z.object({
  id: z.string(),
  author: z.string().default(''),
  personId: z.string().nullable().default(null),
  text: z.string(),
  createdAt: isoDateTime,
});

export const HISTORY_ACTIONS = ['created', 'updated', 'deleted', 'restored', 'imported', 'duplicated'] as const;
export const historyEntrySchema = z.object({
  at: isoDateTime,
  action: z.enum(HISTORY_ACTIONS),
  fields: z.array(z.string()).default([]),
  note: z.string().nullable().default(null),
});

export const SOURCE_TYPES = ['observacao-direta', 'relato-familiar', 'relato-escola', 'registro-saude', 'foto-video', 'outro'] as const;
export const sourceTypeSchema = z.enum(SOURCE_TYPES).meta({
  description: 'Natureza da informação: observacao-direta (presenciado por quem registrou), relato-familiar, relato-escola, registro-saude, foto-video, outro.',
});

export const VISIBILITIES = ['private', 'family'] as const;

export const eventSchema = z
  .object({
    id: z.string().min(1).meta({ description: 'Identificador único (ex.: ev-20261129-a1b2).' }),
    date: isoDate.nullable().meta({ description: 'Data (ou início do intervalo). null quando não há data confirmada.' }),
    datePrecision: datePrecisionSchema.default('exact'),
    dateEnd: isoDate.nullable().default(null).meta({ description: 'Fim do intervalo, quando datePrecision = range.' }),
    title: z.string().min(1).meta({ description: 'Título curto e afetivo.' }),
    shortDescription: text('Resumo de uma linha.'),
    description: text('Descrição do fato observado.'),
    categories: z.array(z.string()).default([]).meta({ description: 'Identificadores das categorias.' }),
    primaryCategory: z.string().nullable().default(null),
    subcategories: z.array(z.string()).default([]),
    tags: z.array(z.string()).default([]),
    people: z.array(z.string()).default([]).meta({ description: 'Identificadores das pessoas presentes.' }),
    location: locationSchema.nullable().default(null),
    importance: z.number().int().min(1).max(5).nullable().default(3).meta({ description: 'Importância afetiva de 1 a 5. null = não informada.' }),
    isFirstTime: z.boolean().nullable().default(false).meta({ description: 'Se foi a primeira vez. null = não informado.' }),
    isFavorite: z.boolean().default(false),
    achievementPhrase: nullableText('Frase para a seção "Há quanto tempo…", completando "Há X dias Vicente …" (ex.: "começou a andar").'),
    media: z.array(mediaRefSchema).default([]),
    relatedEvents: z.array(z.string()).default([]).meta({ description: 'Identificadores de memórias relacionadas.' }),
    parentNotes: text('Palavras dos pais — usadas como citações no livro.'),
    developmentNotes: text('Interpretações sobre desenvolvimento (separadas dos fatos).'),
    originalReport: text('Relato original, como foi contado.'),
    source: text('Origem do registro (ex.: "Relato do pai").'),
    sourceType: sourceTypeSchema.nullable().default('observacao-direta').meta({ description: 'Natureza da informação. null = não informada.' }),
    recordedBy: z.string().nullable().default(null).meta({ description: 'Pessoa (id) que fez o registro.' }),
    visibility: z.enum(VISIBILITIES).default('private'),
    comments: z.array(commentSchema).default([]),
    history: z.array(historyEntrySchema).default([]),
    isDemo: z.boolean().default(false),
    deletedAt: isoDateTime.nullable().default(null),
    createdAt: isoDateTime.nullable().default(null),
    updatedAt: isoDateTime.nullable().default(null),
  })
  .meta({ title: 'Acontecimento', description: 'Um marco, memória ou acontecimento da vida da criança.' });

export const profileSchema = z.object({
  id: z.literal('profile').default('profile'),
  displayName: z.string().min(1).default('Vicente').meta({ description: 'Nome usado nos textos (ex.: "Vicente").' }),
  fullName: nullableText('Nome completo (opcional).'),
  birthDate: isoDate.nullable().default(null).meta({ description: 'Data de nascimento. null enquanto não for informada.' }),
  birthTime: z.string().nullable().default(null),
  birthPlace: z.string().nullable().default(null),
  sex: z.enum(['male', 'female']).nullable().default(null).meta({ description: 'Sexo biológico, usado apenas para as curvas de referência da OMS.' }),
  heroBlobId: z.string().nullable().default(null),
  coverQuote: z.string().nullable().default(null),
  bookTitle: z.string().nullable().default(null),
  isFictional: z.boolean().default(false),
  updatedAt: isoDateTime.nullable().default(null),
});

export const personSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  relation: z.string().default('outro'),
  nickname: z.string().nullable().default(null),
  color: z.string().nullable().default(null),
  avatarBlobId: z.string().nullable().default(null),
  birthday: z
    .string()
    .regex(/^(\d{4}-)?\d{2}-\d{2}$/)
    .nullable()
    .default(null)
    .meta({ description: 'Aniversário "AAAA-MM-DD" ou "MM-DD".' }),
  notes: z.string().default(''),
  order: z.number().default(0),
  isDemo: z.boolean().default(false),
  deletedAt: isoDateTime.nullable().default(null),
  createdAt: isoDateTime.nullable().default(null),
  updatedAt: isoDateTime.nullable().default(null),
});

export const categorySchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  description: z.string().default(''),
  color: z.string().default('#A8C8E8'),
  colorDeep: z.string().default('#2F5F8F'),
  icon: z.string().default('Sparkles'),
  constellation: z.string().nullable().default(null),
  subcategories: z.array(z.string()).default([]),
  order: z.number().default(0),
  hidden: z.boolean().default(false),
  builtIn: z.boolean().default(false),
});

export const WORD_KINDS = ['balbucio', 'vocalizacao', 'imitacao', 'tentativa', 'palavra', 'expressao', 'frase'] as const;
export const WORD_CONFIRMATIONS = ['incerta', 'provavel', 'confirmada'] as const;

export const wordSchema = z
  .object({
    id: z.string().min(1),
    word: z.string().min(1).meta({ description: 'Palavra pretendida (ex.: "água").' }),
    pronunciation: z.string().default('').meta({ description: 'Como a criança fala (ex.: "aba").' }),
    kind: z.enum(WORD_KINDS).default('palavra'),
    confirmation: z.enum(WORD_CONFIRMATIONS).nullable().default('provavel').meta({ description: 'Grau de certeza. null = não informado.' }),
    firstAttemptDate: isoDate.nullable().default(null),
    firstConfirmedDate: isoDate.nullable().default(null),
    recordedDate: isoDate.nullable().default(null).meta({
      description: 'Data em que a família registrou ter ouvido a palavra (ex.: a data da memória vinculada). Não afirma primeira tentativa nem confirmação.',
    }),
    meaning: z.string().default(''),
    context: z.string().default(''),
    saidTo: z.array(z.string()).default([]),
    media: z.array(mediaRefSchema).default([]),
    notes: z.string().default(''),
    isFunny: z.boolean().default(false),
    eventId: z.string().nullable().default(null),
    tags: z.array(z.string()).default([]),
    isDemo: z.boolean().default(false),
    deletedAt: isoDateTime.nullable().default(null),
    createdAt: isoDateTime.nullable().default(null),
    updatedAt: isoDateTime.nullable().default(null),
  })
  .meta({ title: 'Palavra', description: 'Registro do Dicionário do Vicente.' });

export const MEASUREMENT_KINDS = ['consulta', 'casa', 'outro'] as const;
export const growthSchema = z.object({
  id: z.string().min(1),
  date: isoDate,
  weightKg: z.number().positive().max(200).nullable().default(null),
  lengthCm: z.number().positive().max(250).nullable().default(null),
  headCm: z.number().positive().max(80).nullable().default(null),
  measurementMethod: z.enum(['deitado', 'em-pe']).nullable().default(null).meta({ description: 'Como o comprimento/altura foi medido (deitado ou em pé).' }),
  kind: z.enum(MEASUREMENT_KINDS).nullable().default('consulta').meta({ description: 'Onde foi medido. null = não informado.' }),
  professional: z.string().nullable().default(null),
  place: z.string().nullable().default(null),
  notes: z.string().default(''),
  eventId: z.string().nullable().default(null).meta({ description: 'Memória em que a medida foi registrada.' }),
  isDemo: z.boolean().default(false),
  deletedAt: isoDateTime.nullable().default(null),
  createdAt: isoDateTime.nullable().default(null),
  updatedAt: isoDateTime.nullable().default(null),
});

export const letterSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  body: z.string().default(''),
  author: z.string().default(''),
  authorPersonId: z.string().nullable().default(null),
  writtenAt: isoDate,
  deliverAt: isoDate.nullable().default(null),
  deliverAtAge: z
    .object({ years: z.number().int().min(0).max(120), months: z.number().int().min(0).max(11).default(0) })
    .nullable()
    .default(null),
  sealed: z.boolean().default(true),
  isDemo: z.boolean().default(false),
  deletedAt: isoDateTime.nullable().default(null),
  createdAt: isoDateTime.nullable().default(null),
  updatedAt: isoDateTime.nullable().default(null),
});

export const STORY_KINDS = ['frase', 'historia', 'curiosidade'] as const;
export const storySchema = z.object({
  id: z.string().min(1),
  date: isoDate.nullable().default(null),
  kind: z.enum(STORY_KINDS).default('frase'),
  title: z.string().default(''),
  text: z.string().min(1),
  context: z.string().default(''),
  people: z.array(z.string()).default([]),
  tags: z.array(z.string()).default([]),
  eventId: z.string().nullable().default(null),
  isDemo: z.boolean().default(false),
  deletedAt: isoDateTime.nullable().default(null),
  createdAt: isoDateTime.nullable().default(null),
  updatedAt: isoDateTime.nullable().default(null),
});

export const skillLinkSchema = z
  .object({
    id: z.string().min(1),
    fromEventId: z.string().min(1),
    toEventId: z.string().min(1),
    track: z.string().nullable().default(null).meta({ description: 'Nome da trilha (ex.: "Locomoção").' }),
    note: z.string().default(''),
    isDemo: z.boolean().default(false),
  })
  .meta({
    title: 'Ligação da árvore de conquistas',
    description: 'Relação configurada pela família entre dois acontecimentos registrados. Não representa dependência clínica.',
  });

export const savedFilterSchema = z.object({
  id: z.string(),
  name: z.string(),
  filter: z.record(z.string(), z.unknown()),
  createdAt: isoDateTime,
});

export const datasetSchema = z
  .object({
    format: z.literal(DATA_FORMAT).default(DATA_FORMAT),
    schemaVersion: z.number().int().default(SCHEMA_VERSION),
    exportedAt: isoDateTime.nullable().default(null),
    isDemo: z.boolean().default(false),
    profile: profileSchema.nullable().default(null),
    categories: z.array(categorySchema).default([]),
    people: z.array(personSchema).default([]),
    events: z.array(eventSchema).default([]),
    words: z.array(wordSchema).default([]),
    growth: z.array(growthSchema).default([]),
    letters: z.array(letterSchema).default([]),
    stories: z.array(storySchema).default([]),
    skillLinks: z.array(skillLinkSchema).default([]),
    savedFilters: z.array(savedFilterSchema).default([]),
  })
  .meta({ title: 'Universo Vicente — arquivo de dados', description: 'Formato de importação/exportação versionado.' });

export type DatePrecision = z.infer<typeof datePrecisionSchema>;
export type MediaType = z.infer<typeof mediaTypeSchema>;
export type MediaRef = z.infer<typeof mediaRefSchema>;
export type EventLocation = z.infer<typeof locationSchema>;
export type EventComment = z.infer<typeof commentSchema>;
export type HistoryEntry = z.infer<typeof historyEntrySchema>;
export type SourceType = z.infer<typeof sourceTypeSchema>;
export type MemoryEvent = z.infer<typeof eventSchema>;
export type Profile = z.infer<typeof profileSchema>;
export type Person = z.infer<typeof personSchema>;
export type Category = z.infer<typeof categorySchema>;
export type WordKind = (typeof WORD_KINDS)[number];
export type WordConfirmation = (typeof WORD_CONFIRMATIONS)[number];
export type Word = z.infer<typeof wordSchema>;
export type GrowthMeasurement = z.infer<typeof growthSchema>;
export type Letter = z.infer<typeof letterSchema>;
export type StoryKind = (typeof STORY_KINDS)[number];
export type Story = z.infer<typeof storySchema>;
export type SkillLink = z.infer<typeof skillLinkSchema>;
export type SavedFilter = z.infer<typeof savedFilterSchema>;
export type Dataset = z.infer<typeof datasetSchema>;
export type EventInput = z.input<typeof eventSchema>;

/** Coleções persistidas no armazenamento local. */
export const COLLECTIONS = ['events', 'people', 'categories', 'words', 'growth', 'letters', 'stories', 'skillLinks', 'savedFilters'] as const;
export type CollectionName = (typeof COLLECTIONS)[number];

export interface CollectionTypes {
  events: MemoryEvent;
  people: Person;
  categories: Category;
  words: Word;
  growth: GrowthMeasurement;
  letters: Letter;
  stories: Story;
  skillLinks: SkillLink;
  savedFilters: SavedFilter;
}

export function emptyDataset(): Dataset {
  return datasetSchema.parse({});
}

export function makeEvent(input: EventInput): MemoryEvent {
  return eventSchema.parse(input);
}

/** Esquema de cada item por coleção (validação individual de registros). */
export const COLLECTION_SCHEMAS = {
  events: eventSchema,
  people: personSchema,
  categories: categorySchema,
  words: wordSchema,
  growth: growthSchema,
  letters: letterSchema,
  stories: storySchema,
  skillLinks: skillLinkSchema,
  savedFilters: savedFilterSchema,
} as const satisfies Record<CollectionName, z.ZodType>;
