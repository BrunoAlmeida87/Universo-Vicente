import { describe, expect, it } from 'vitest';
import { formatCountdown, letterInfo } from './letters';
import type { Letter } from '@/domain/schema';

const letter = (p: Partial<Letter>): Letter => ({
  id: 'l',
  title: 'Carta',
  body: '',
  author: '',
  authorPersonId: null,
  writtenAt: '2025-01-01',
  deliverAt: null,
  deliverAtAge: null,
  sealed: true,
  isDemo: false,
  deletedAt: null,
  createdAt: null,
  updatedAt: null,
  ...p,
});

describe('cartas para o futuro', () => {
  it('calcula a data de abertura pela idade, inclusive para quem nasceu em 29/02', () => {
    const i = letterInfo(letter({ deliverAtAge: { years: 18, months: 0 } }), '2024-02-29', '2026-01-01');
    expect(i.deliverDate).toBe('2042-02-28');
    expect(i.state).toBe('selada');
  });

  it('fica pronta quando a data chega e aberta quando não está selada', () => {
    expect(letterInfo(letter({ deliverAt: '2026-01-01' }), null, '2026-01-01').state).toBe('pronta');
    expect(letterInfo(letter({ deliverAt: '2026-01-02' }), null, '2026-01-01').daysUntil).toBe(1);
    expect(letterInfo(letter({ deliverAt: '2020-01-01', sealed: false }), null, '2026-01-01').state).toBe('aberta');
  });

  it('sem nascimento, a abertura por idade fica pendente (nunca inventa uma data)', () => {
    const i = letterInfo(letter({ deliverAtAge: { years: 10, months: 0 } }), null, '2026-01-01');
    expect(i.deliverDate).toBeNull();
    expect(i.missingBirth).toBe(true);
    expect(i.state).toBe('selada');
  });

  it('contagem regressiva legível', () => {
    expect(formatCountdown(0)).toBe('já pode ser aberta');
    expect(formatCountdown(1)).toBe('abre amanhã');
    expect(formatCountdown(45)).toBe('abre em 45 dias');
    expect(formatCountdown(200)).toBe('abre em cerca de 7 meses');
    expect(formatCountdown(365 * 16 + 120)).toBe('abre em cerca de 16 anos e 4 meses');
  });
});
