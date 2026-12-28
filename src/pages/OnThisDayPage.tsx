import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { CakeSlice, ChevronLeft, ChevronRight, Mail, MessageCircle, Quote } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, Card, Segmented } from '@/components/ui/primitives';
import { EmptyState } from '@/components/ui/feedback';
import { EventCard } from '@/components/events/EventCard';
import { useActiveEvents, useBirthDate, useToday } from '@/hooks/useAppData';
import { useData } from '@/stores/data';
import { useUI } from '@/stores/ui';
import { onThisDay } from '@/lib/stats';
import { addDays, diffDays, isValidISODate, MONTHS_PT } from '@/lib/dates';
import { formatAgeLong, safeAgeAt } from '@/lib/age';
import { wordDate } from '@/lib/words';
import { pluralize, quoted } from '@/lib/text';
import { sortEvents } from '@/domain/events';
import type { MemoryEvent } from '@/domain/schema';

type Tolerance = '0' | '3' | '7';

/** Distância circular (em dias) entre dois "MM-DD", ignorando o ano. */
function dayOfYearDistance(a: string, b: string) {
  const ref = (md: string) => diffDays('2024-01-01', `2024-${md}`);
  const d = Math.abs(ref(a) - ref(b));
  return Math.min(d, 366 - d);
}

export default function OnThisDayPage() {
  const today = useToday();
  const events = useActiveEvents();
  const words = useData((s) => s.words);
  const stories = useData((s) => s.stories);
  const letters = useData((s) => s.letters);
  const birthDate = useBirthDate();
  const openEvent = useUI((s) => s.openEvent);
  const [params, setParams] = useSearchParams();
  const md = params.get('dia');
  const ref = md && /^\d{2}-\d{2}$/.test(md) && isValidISODate(`2024-${md}`) ? `${today.slice(0, 4)}-${md}` : today;
  // 29/02 fora de ano bissexto: usa 28/02 como data de referência do ano corrente.
  const refDate = isValidISODate(ref) ? ref : `${today.slice(0, 4)}-02-28`;
  const dayMonth = md && isValidISODate(`2024-${md}`) ? md : today.slice(5);
  const setDay = (iso: string) => setParams((p) => (iso.slice(5) === today.slice(5) ? p.delete('dia') : p.set('dia', iso.slice(5)), p), { replace: true });
  const [tol, setTol] = useState<Tolerance>('0');

  // Ano de referência: o próximo após a data escolhida, para incluir o ano corrente se a data já passou.
  const probe = `${Number(today.slice(0, 4)) + 1}-${dayMonth}`;
  const matches = useMemo(
    () => onThisDay(events, isValidISODate(probe) ? probe : `${Number(today.slice(0, 4)) + 1}-02-28`, Number(tol)).filter((e) => e.date! <= today),
    [events, probe, tol, today],
  );
  const byYear = useMemo(() => {
    const map = new Map<string, MemoryEvent[]>();
    for (const e of matches) map.set(e.date!.slice(0, 4), [...(map.get(e.date!.slice(0, 4)) ?? []), e]);
    return [...map.entries()].sort(([a], [b]) => b.localeCompare(a));
  }, [matches]);
  const sameDay = (d: string | null) => {
    if (!d || d > today) return false;
    if (tol === '0') return d.slice(5) === dayMonth;
    return dayOfYearDistance(d.slice(5), dayMonth) <= Number(tol);
  };
  const dayWords = words.filter((w) => !w.deletedAt && sameDay(wordDate(w)));
  const dayStories = stories.filter((s) => !s.deletedAt && sameDay(s.date));
  const dayLetters = letters.filter((l) => !l.deletedAt && sameDay(l.writtenAt));
  const isBirthday = birthDate && birthDate.slice(5) === dayMonth;
  const nearest = useMemo(() => {
    if (matches.length) return [];
    return sortEvents(events.filter((e) => e.date && e.date <= today && (e.datePrecision === 'exact' || e.datePrecision === 'approximate')))
      .map((e) => ({ e, d: dayOfYearDistance(e.date!.slice(5), dayMonth) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 4);
  }, [matches, events, today, dayMonth]);
  const [d, m] = [Number(dayMonth.slice(3)), Number(dayMonth.slice(0, 2))];
  const thisYear = Number(today.slice(0, 4));

  return (
    <div className="pb-10">
      <PageHeader eyebrow="Viagens no tempo" title="Neste dia" description="O que aconteceu neste mesmo dia em outros anos." />
      <div className="space-y-5 px-4 sm:px-6 lg:px-10">
        <Card className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" aria-label="Dia anterior" onClick={() => setDay(addDays(refDate, -1))} icon={<ChevronLeft className="size-4" />} />
            <div className="min-w-44 text-center">
              <p className="font-display text-3xl text-ink">
                {d} de {MONTHS_PT[m - 1]}
              </p>
              <p className="text-[12px] text-ink-faint">{dayMonth === today.slice(5) ? 'hoje' : 'dia escolhido'}</p>
            </div>
            <Button variant="ghost" size="sm" aria-label="Dia seguinte" onClick={() => setDay(addDays(refDate, 1))} icon={<ChevronRight className="size-4" />} />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {dayMonth !== today.slice(5) && (
              <Button variant="subtle" size="sm" onClick={() => setDay(today)}>
                Voltar para hoje
              </Button>
            )}
            <Segmented<Tolerance>
              size="sm"
              ariaLabel="Tolerância"
              value={tol}
              onChange={setTol}
              options={[
                { value: '0', label: 'Exatamente' },
                { value: '3', label: '± 3 dias' },
                { value: '7', label: '± 1 semana' },
              ]}
            />
          </div>
        </Card>

        {isBirthday && (
          <p className="flex items-center gap-2 rounded-2xl bg-gold/20 px-4 py-3 text-[14px] text-ink">
            <CakeSlice className="size-5 text-gold-ink" /> Dia do aniversário.
          </p>
        )}

        {byYear.length > 0 ? (
          byYear.map(([year, list]) => {
            const ago = thisYear - Number(year) - (`${thisYear}-${dayMonth}` > today ? 1 : 0);
            const age = safeAgeAt(birthDate, list[0].date);
            return (
              <section key={year} aria-labelledby={`y-${year}`}>
                <h2 id={`y-${year}`} className="mb-3 flex flex-wrap items-baseline gap-x-3 font-display text-2xl text-ink">
                  {ago <= 0 ? 'Este ano' : ago === 1 ? 'Há 1 ano' : `Há ${ago} anos`}
                  <span className="text-sm font-normal text-ink-faint">
                    {year}
                    {age && !age.beforeBirth ? ` · com ${formatAgeLong(age)}` : ''}
                  </span>
                </h2>
                <div className="grid gap-4 md:grid-cols-2">
                  {list.map((e) => (
                    <EventCard key={e.id} event={e} />
                  ))}
                </div>
              </section>
            );
          })
        ) : (
          <div className="space-y-4">
            <EmptyState
              kind="moon"
              title="Nada registrado neste dia em outros anos"
              description={tol === '0' ? 'Experimente ampliar para ± 3 dias ou ± 1 semana.' : 'Os registros mais próximos desta data aparecem abaixo.'}
            />
            {nearest.length > 0 && (
              <div>
                <h2 className="mb-2 text-[12px] font-bold tracking-[0.12em] text-ink-faint uppercase">Mais perto desta data</h2>
                <div className="divide-y divide-line rounded-2xl border border-line bg-surface">
                  {nearest.map(({ e, d: dist }) => (
                    <div key={e.id} className="flex items-center gap-2 pr-3">
                      <EventCard event={e} variant="compact" className="flex-1 rounded-none" onOpen={openEvent} />
                      <span className="shrink-0 text-[12px] text-ink-faint">{pluralize(dist, 'dia', 'dias')} de diferença</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {(dayWords.length > 0 || dayStories.length > 0 || dayLetters.length > 0) && (
          <div className="grid gap-4 md:grid-cols-3">
            {dayWords.length > 0 && (
              <Card className="p-4">
                <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink">
                  <MessageCircle className="size-4 text-ink-faint" /> Palavras deste dia
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {dayWords.map((w) => (
                    <span key={w.id} className="rounded-full border border-line px-3 py-1 font-display text-[15px] text-ink" title={wordDate(w) ?? ''}>
                      {w.word} <span className="font-sans text-[11px] text-ink-faint">{wordDate(w)!.slice(0, 4)}</span>
                    </span>
                  ))}
                </div>
              </Card>
            )}
            {dayStories.length > 0 && (
              <Card className="p-4">
                <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink">
                  <Quote className="size-4 text-ink-faint" /> Frases e histórias
                </h3>
                <ul className="space-y-2 text-[14px] text-ink">
                  {dayStories.map((s) => (
                    <li key={s.id}>
                      {quoted(s.text)} <span className="text-[11px] text-ink-faint">{s.date!.slice(0, 4)}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
            {dayLetters.length > 0 && (
              <Card className="p-4">
                <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink">
                  <Mail className="size-4 text-ink-faint" /> Cartas escritas neste dia
                </h3>
                <ul className="space-y-1 text-[14px] text-ink">
                  {dayLetters.map((l) => (
                    <li key={l.id}>
                      {l.title} <span className="text-[11px] text-ink-faint">{l.writtenAt.slice(0, 4)}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
