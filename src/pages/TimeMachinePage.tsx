import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, Segmented } from '@/components/ui/primitives';
import { EmptyState } from '@/components/ui/feedback';
import { MomentPanel, MomentPicker, type MomentMode } from '@/features/moments/MomentPanel';
import { useBirthDate, useToday } from '@/hooks/useAppData';
import { useData } from '@/stores/data';
import { momentAt } from '@/lib/moments';
import { dateAtAge, ageAt } from '@/lib/age';
import { isValidISODate } from '@/lib/dates';

type Radius = '7' | '15' | '30';

export default function TimeMachinePage() {
  const events = useData((s) => s.events);
  const words = useData((s) => s.words);
  const growth = useData((s) => s.growth);
  const stories = useData((s) => s.stories);
  const birthDate = useBirthDate();
  const today = useToday();
  const [params, setParams] = useSearchParams();
  const fallback = birthDate ? dateAtAge(birthDate, 0, Math.max(0, Math.floor(ageAt(birthDate, today).totalMonths / 2))) : today;
  const param = params.get('d');
  const date = param && isValidISODate(param) && param <= today ? param : fallback;
  const setDate = (d: string) => setParams((p) => (p.set('d', d), p), { replace: true });
  const [mode, setMode] = useState<MomentMode>('idade');
  const [radius, setRadius] = useState<Radius>('15');
  const moment = useMemo(() => momentAt({ events, words, growth, stories }, date, Number(radius), today), [events, words, growth, stories, date, radius, today]);
  const jumps = birthDate
    ? [
        { label: 'Nascimento', date: birthDate },
        ...[1, 3, 6, 12, 18, 24, 36, 48]
          .map((m) => ({
            label: m < 12 ? `${m} ${m === 1 ? 'mês' : 'meses'}` : m % 12 === 0 ? `${m / 12} ${m === 12 ? 'ano' : 'anos'}` : `${Math.floor(m / 12)} ano e meio`,
            date: dateAtAge(birthDate, 0, m),
          }))
          .filter((j) => j.date <= today),
        { label: 'Hoje', date: today },
      ]
    : [];

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Viagens no tempo"
        title="Máquina do tempo"
        description="Escolha uma idade ou uma data e veja o que foi registrado naquela época: fotos, memórias, palavras e medidas."
      />
      <div className="space-y-5 px-4 sm:px-6 lg:px-10">
        {!events.some((e) => !e.deletedAt) ? (
          <EmptyState kind="moon" title="Ainda não há memórias" description="A máquina do tempo mostra o que foi registrado em cada época." />
        ) : (
          <>
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto]">
              <MomentPicker value={date} onChange={setDate} birthDate={birthDate} today={today} mode={mode} onModeChange={setMode} label="Viajar para" />
              <Card className="flex flex-col justify-center gap-2 p-4">
                <p className="text-sm font-semibold text-ink">Janela da época</p>
                <Segmented<Radius>
                  size="sm"
                  ariaLabel="Janela ao redor da data"
                  value={radius}
                  onChange={setRadius}
                  options={[
                    { value: '7', label: '± 1 semana' },
                    { value: '15', label: '± 15 dias' },
                    { value: '30', label: '± 1 mês' },
                  ]}
                />
              </Card>
            </div>
            {jumps.length > 0 && (
              <nav aria-label="Atalhos de idade" className="flex flex-wrap gap-1.5">
                {jumps.map((j) => (
                  <button
                    key={j.label}
                    type="button"
                    onClick={() => setDate(j.date)}
                    aria-pressed={j.date === date}
                    className="rounded-full border border-line bg-surface px-3 py-1 text-[13px] text-ink-soft hover:border-line-strong hover:text-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-bg"
                  >
                    {j.label}
                  </button>
                ))}
              </nav>
            )}
            <Card className="p-5 sm:p-7">
              <MomentPanel moment={moment} birthDate={birthDate} />
            </Card>
          </>
        )}
      </div>
    </div>
  );
}
