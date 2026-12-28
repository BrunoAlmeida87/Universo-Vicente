import type { DatePrecision, MediaType, SourceType, WordConfirmation, WordKind, StoryKind } from './schema';

export const DATE_PRECISION_LABELS: Record<DatePrecision, string> = {
  exact: 'Data exata',
  approximate: 'Data aproximada',
  month: 'Somente o mês',
  year: 'Somente o ano',
  range: 'Intervalo de datas',
  unknown: 'Sem data confirmada',
};

export const MEDIA_TYPE_LABELS: Record<MediaType, string> = {
  photo: 'Fotografia',
  video: 'Vídeo',
  audio: 'Áudio',
  document: 'Documento',
};

export const SOURCE_TYPE_LABELS: Record<SourceType, string> = {
  'observacao-direta': 'Observação direta',
  'relato-familiar': 'Relato de familiar',
  'relato-escola': 'Relato da escola',
  'registro-saude': 'Registro de saúde',
  'foto-video': 'Foto ou vídeo',
  outro: 'Outro',
};

export const WORD_KIND_LABELS: Record<WordKind, string> = {
  balbucio: 'Balbucio',
  vocalizacao: 'Vocalização',
  imitacao: 'Imitação',
  tentativa: 'Tentativa de palavra',
  palavra: 'Palavra com significado',
  expressao: 'Expressão',
  frase: 'Frase',
};

export const WORD_KIND_DESCRIPTIONS: Record<WordKind, string> = {
  balbucio: 'Sequências de sílabas sem significado aparente (ba-ba, da-da).',
  vocalizacao: 'Sons, gritinhos e risadas usados para se expressar.',
  imitacao: 'Repetição de um som ou palavra logo após ouvi-la.',
  tentativa: 'Primeiras tentativas de dizer uma palavra conhecida.',
  palavra: 'Palavra usada espontaneamente e com significado.',
  expressao: 'Expressões curtas com sentido próprio ("acabou!", "de novo").',
  frase: 'Combinação de duas ou mais palavras.',
};

export const WORD_CONFIRMATION_LABELS: Record<WordConfirmation, string> = {
  incerta: 'Incerta',
  provavel: 'Provável',
  confirmada: 'Confirmada',
};

export const STORY_KIND_LABELS: Record<StoryKind, string> = {
  frase: 'Frase engraçada',
  historia: 'Pequena história',
  curiosidade: 'Curiosidade',
};

export const RELATION_OPTIONS: Array<{ id: string; label: string }> = [
  { id: 'mae', label: 'Mãe' },
  { id: 'pai', label: 'Pai' },
  { id: 'avo-materna', label: 'Avó materna' },
  { id: 'avo-materno', label: 'Avô materno' },
  { id: 'avo-paterna', label: 'Avó paterna' },
  { id: 'avo-paterno', label: 'Avô paterno' },
  { id: 'irmao', label: 'Irmão / irmã' },
  { id: 'tio', label: 'Tio / tia' },
  { id: 'primo', label: 'Primo / prima' },
  { id: 'padrinho', label: 'Padrinho / madrinha' },
  { id: 'amigo', label: 'Amigo / amiga' },
  { id: 'escola', label: 'Escola / cuidador(a)' },
  { id: 'saude', label: 'Profissional de saúde' },
  { id: 'pet', label: 'Animal de estimação' },
  { id: 'outro', label: 'Outra relação' },
];

export function relationLabel(id: string): string {
  return RELATION_OPTIONS.find((r) => r.id === id)?.label ?? id;
}

export const IMPORTANCE_LABELS: Record<number, string> = {
  1: 'Pequeno detalhe',
  2: 'Momento bonito',
  3: 'Memória especial',
  4: 'Marco importante',
  5: 'Inesquecível',
};

/** Rótulos para campos que podem vir sem informação (null) — nunca substituídos por um valor inventado. */
export function importanceLabel(value: number | null): string {
  return value ? (IMPORTANCE_LABELS[value] ?? `Importância ${value}`) : 'Importância não informada';
}

export function sourceTypeLabel(value: SourceType | null): string {
  return value ? SOURCE_TYPE_LABELS[value] : 'Tipo de origem não informado';
}

export function confirmationLabel(value: WordConfirmation | null): string {
  return value ? WORD_CONFIRMATION_LABELS[value] : 'Certeza não informada';
}

/** Nomes legíveis dos campos, para histórico e revisão de importação. */
export const FIELD_LABELS: Record<string, string> = {
  date: 'data',
  datePrecision: 'precisão da data',
  dateEnd: 'fim do intervalo',
  title: 'título',
  shortDescription: 'resumo',
  description: 'descrição',
  categories: 'categorias',
  primaryCategory: 'categoria principal',
  subcategories: 'subcategorias',
  tags: 'tags',
  people: 'pessoas',
  location: 'local',
  importance: 'importância',
  isFirstTime: 'primeira vez',
  isFavorite: 'favorita',
  media: 'mídias',
  relatedEvents: 'memórias relacionadas',
  parentNotes: 'notas da família',
  developmentNotes: 'observações sobre o desenvolvimento',
  originalReport: 'relato original',
  achievementPhrase: 'frase de conquista',
  source: 'fonte',
  sourceType: 'tipo de origem',
  visibility: 'visibilidade',
  comments: 'comentários',
  recordedBy: 'registrado por',
  deletedAt: 'lixeira',
  word: 'palavra',
  pronunciation: 'pronúncia',
  kind: 'tipo',
  confirmation: 'certeza',
  firstAttemptDate: 'primeira tentativa',
  firstConfirmedDate: 'confirmação',
  recordedDate: 'data do registro',
  meaning: 'significado',
  context: 'contexto',
  saidTo: 'disse para',
  notes: 'observações',
  isFunny: 'engraçada',
  eventId: 'memória vinculada',
  weightKg: 'peso',
  lengthCm: 'comprimento',
  headCm: 'perímetro cefálico',
  measurementMethod: 'método',
  professional: 'profissional',
  place: 'local',
  name: 'nome',
  nickname: 'apelido',
  relation: 'parentesco',
  color: 'cor',
  birthday: 'aniversário',
  order: 'ordem',
  label: 'nome',
  displayName: 'nome de exibição',
  fullName: 'nome completo',
  birthDate: 'data de nascimento',
  birthTime: 'hora do nascimento',
  birthPlace: 'local de nascimento',
  sex: 'sexo (para as curvas da OMS)',
  heroBlobId: 'foto principal',
  coverQuote: 'frase da capa',
  bookTitle: 'título do livro',
};

export function fieldLabels(fields: string[]): string {
  return fields.map((f) => FIELD_LABELS[f] ?? f).join(', ');
}
