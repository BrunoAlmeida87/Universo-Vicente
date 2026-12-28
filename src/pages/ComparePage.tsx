import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/primitives';
import { EmptyState } from '@/components/ui/feedback';
import { MomentPanel, MomentPicker, momentTitle, type MomentMode } from '@/features/moments/MomentPanel';
import { useBirthDate, useToday } from '@/hooks/useAppData';
import { useData } from '@/stores/data';
import { measurementDelta, momentAt } from '@/lib/moments';
import { ageAt, dateAtAge, formatMonthsAsAge } from '@/lib/age';
import { diffDays, isValidISODate } from '@/lib/dates';
import { wordDate } from '@/lib/words';
import { pluralize } from '@/lib/text';

const fmtDelta = (v: number | null, unit: string, digits: number) =>
  v === null ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits })} ${unit}`;

export default function ComparePage() {
  const events = useData((s) => s.events);
  const words = useData((s) => s.words);
  const growth = useData((s) => s.growth);
  const stories = useData((s) => s.stories);
  const birthDate = useBirthDate();
  const today = useToday();
  const [params, setParams] = useSearchParams();
  const totalMonths = birthDate ? ageAt(birthDate, today).totalMonths : 0;
  const defA = birthDate ? dateAtAge(birthDate, 0, Math.max(0, totalMonths - 12)) : today;
  const read = (k: string, fb: string) => {
    const v = params.get(k);
    return v && isValidISODate(v) && v <= today ? v : fb;
  };
  const a = read('a', defA);
  const b = read('b', today);
  const set = (k: 'a' | 'b', v: string) => setParams((p) => (p.set(k, v), p), { replace: true });
  const [modeA, setModeA] = useState<MomentMode>('idade');
  const [modeB, setModeB] = useState<MomentMode>('idade');
  const data = { events, words, growth, stories };
  const mA = useMemo(() => momentAt(data, a, 15, today), [events, words, growth, stories, a, today]); // eslint-disable-line react-hooks/exhaustive-deps
  const mB = useMemo(() => momentAt(data, b, 15, today), [events, words, growth, stories, b, today]); // eslint-disable-line react-hooks/exhaustive-deps
  const [first, second] = a <= b ? [a, b] : [b, a];
  const between = events.filter((e) => !e.deletedAt && e.date && e.date > first && e.date <= second);
  const wordsBetween = words.filter((w) => {
    const d = wordDate(w);
    return !w.deletedAt && d !== null && d > first && d <= second;
  });
  const days = Math.abs(diffDays(a, b));
  const [early, late] = a <= b ? [mA, mB] : [mB, mA];

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Viagens no tempo"
        title="Compare dois momentos"
        description="Dois recortes lado a lado — o que foi registrado em cada época e o que mudou entre eles. Não é uma avaliação."
      />
      <div className="space-y-5 px-4 sm:px-6 lg:px-10">
        {!events.some((e) => !e.deletedAt) ? (
          <EmptyState kind="moon" title="Ainda não há memórias" description="Registre memórias para comparar épocas." />
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-2">
              <MomentPicker value={a} onChange={(v) => set('a', v)} birthDate={birthDate} today={today} mode={modeA} onModeChange={setModeA} label="Momento A" />
              <MomentPicker value={b} onChange={(v) => set('b', v)} birthDate={birthDate} today={today} mode={modeB} onModeChange={setModeB} label="Momento B" />
            </div>

            <Card className="p-4 sm:p-5">
              <p className="flex flex-wrap items-center gap-2 font-display text-xl text-ink">
                {momentTitle(early.date, birthDate)} <ArrowRight className="size-4 text-ink-faint" /> {momentTitle(late.date, birthDate)}
              </p>
              <p className="mt-1 text-[13px] text-ink-faint">
                {days === 0
                  ? 'Mesmo dia.'
                  : `${pluralize(days, 'dia', 'dias')} entre os dois momentos${birthDate && days >= 30 ? ` (cerca de ${formatMonthsAsAge(Math.round(days / 30.4375))})` : ''}.`}
              </p>
              <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                {[
                  ['Memórias registradas entre eles', between.length.toLocaleString('pt-BR')],
                  ['Primeiras vezes entre eles', between.filter((e) => e.isFirstTime).length.toLocaleString('pt-BR')],
                  ['Entradas novas no dicionário', wordsBetween.length.toLocaleString('pt-BR')],
                  ['Peso', fmtDelta(measurementDelta(early.weight, late.weight, 'weightKg'), 'kg', 2)],
                  ['Comprimento', fmtDelta(measurementDelta(early.length, late.length, 'lengthCm'), 'cm', 1)],
                  ['Perímetro cefálico', fmtDelta(measurementDelta(early.head, late.head, 'headCm'), 'cm', 1)],
                ].map(([l, v]) => (
                  <div key={l} className="rounded-2xl bg-surface-2/60 px-3 py-2.5">
                    <dt className="text-[11.5px] font-semibold text-ink-faint">{l}</dt>
                    <dd className="mt-0.5 text-lg font-semibold text-ink" data-sensitive={['Peso', 'Comprimento', 'Perímetro cefálico'].includes(l) ? 'text' : undefined}>
                      {v}
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-xs text-ink-faint">
                As diferenças de medida usam a última medida registrada até cada data. Contagens refletem o que foi anotado, não o ritmo de desenvolvimento.
              </p>
            </Card>

            <div className="grid gap-5 lg:grid-cols-2">
              <Card className="p-5">
                <MomentPanel moment={mA} birthDate={birthDate} label="Momento A" compact />
              </Card>
              <Card className="p-5">
                <MomentPanel moment={mB} birthDate={birthDate} label="Momento B" compact />
              </Card>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
