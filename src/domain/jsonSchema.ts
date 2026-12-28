/**
 * JSON Schema público do formato de dados, gerado a partir dos esquemas Zod.
 * `npm run schema` grava os arquivos em docs/schema/; um teste garante que eles
 * estão em dia com o código.
 */
import { z } from 'zod';
import { DATA_FORMAT, datasetSchema, eventSchema, SCHEMA_VERSION } from './schema';

const opts = { io: 'input', unrepresentable: 'any' } as const;

export function buildJsonSchemas() {
  return {
    'universo-vicente.schema.json': { $id: 'universo-vicente.schema.json', ...z.toJSONSchema(datasetSchema, opts) },
    'evento.schema.json': { $id: 'evento.schema.json', ...z.toJSONSchema(eventSchema, opts) },
    'exemplo-importacao.json': EXAMPLE_IMPORT,
  };
}

/** Exemplo mínimo e fictício de arquivo de importação: datas exata, aproximada, de mês, intervalo e sem data. */
export const EXAMPLE_IMPORT = {
  format: DATA_FORMAT,
  schemaVersion: SCHEMA_VERSION,
  isDemo: false,
  people: [{ id: 'mae', name: 'Nome da mãe', relation: 'mae', nickname: 'Mamãe' }],
  events: [
    {
      id: 'ev-exemplo-1',
      date: '2025-03-14',
      datePrecision: 'exact',
      title: 'Primeiro sorriso de resposta',
      description: 'Sorriu quando a mãe falou com ele, logo depois da mamada.',
      originalReport: 'Contado pela mãe no mesmo dia.',
      parentNotes: 'Parecia que ele estava conversando comigo.',
      developmentNotes: '',
      categories: ['socioemocional'],
      primaryCategory: 'socioemocional',
      people: ['mae'],
      isFirstTime: true,
      importance: 5,
      source: 'Relato da mãe',
      sourceType: 'relato-familiar',
    },
    {
      id: 'ev-exemplo-2',
      date: '2025-06-01',
      datePrecision: 'month',
      title: 'Começou a provar frutas amassadas',
      categories: ['alimentacao'],
      source: 'Lembrança da família; dia exato desconhecido',
      sourceType: 'relato-familiar',
    },
    {
      id: 'ev-exemplo-3',
      date: '2025-07-10',
      datePrecision: 'range',
      dateEnd: '2025-07-14',
      title: 'Primeira viagem para a praia',
      categories: ['experiencias'],
      location: { name: 'Praia (exemplo)', latitude: null, longitude: null },
    },
    {
      id: 'ev-exemplo-4',
      date: null,
      datePrecision: 'unknown',
      title: 'Uma história sem data confirmada',
      description: 'Quando a data não é conhecida, use null — nunca invente uma data.',
      categories: [],
    },
  ],
  words: [{ id: 'w-exemplo', word: 'água', pronunciation: 'aga', kind: 'palavra', confirmation: 'confirmada', firstConfirmedDate: '2025-11-02' }],
};
