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
