import { ChevronLeft, ChevronRight, Quote } from 'lucide-react';
import { EventCard } from '@/components/events/EventCard';
import { MediaImage } from '@/components/media/Media';
import { Button, Card, Field, Input, Segmented } from '@/components/ui/primitives';
import { useUI } from '@/stores/ui';
import { formatAgeLong, formatMonthsAsAge, safeAgeAt, dateAtAge, ageAt } from '@/lib/age';
import { capitalize, diffDays, formatLongDate, formatShortDate } from '@/lib/dates';
import { measurementAgeDays, type Moment } from '@/lib/moments';
import { pluralize } from '@/lib/text';
import { cn } from '@/lib/cn';
import type { GrowthMeasurement } from '@/domain/schema';

export function momentTitle(date: string, birthDate: string | null): string {
  const age = safeAgeAt(birthDate, date);
  if (!age) return capitalize(formatLongDate(date));
  if (age.beforeBirth) return 'Antes do nascimento';
  if (age.totalDays === 0) return 'O dia do nascimento';
  return formatAgeLong(age);
}

function Measure({
  label,
  m,
  field,
  unit,
  digits,
  date,
}: {
  label: string;
  m: GrowthMeasurement | null;
  field: 'weightKg' | 'lengthCm' | 'headCm';
  unit: string;
  digits: number;
  date: string;
}) {
  const age = measurementAgeDays(m, date);
  return (
    <div className="rounded-2xl bg-surface-2/60 px-3 py-2.5">
      <p className="text-[11.5px] font-semibold text-ink-faint">{label}</p>
      {m && m[field] !== null ? (
        <>
          <p className="mt-0.5 text-[17px] font-semibold text-ink" data-sensitive="text">
            {m[field]!.toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits })} <span className="text-xs font-normal text-ink-faint">{unit}</span>
          </p>
          <p className={cn('text-[11px]', age !== null && age > 45 ? 'text-terracotta-deep dark:text-terracotta' : 'text-ink-faint')}>
            {age === 0 ? 'medido neste dia' : `medido em ${formatShortDate(m.date)}`}
          </p>
        </>
      ) : (
        <p className="mt-1 text-[13px] text-ink-faint">Sem medida até aqui</p>
      )}
    </div>
  );
}

/** Resumo de um momento: fotos, contagens, medidas, memórias e palavras. */
export function MomentPanel({ moment, birthDate, label, compact }: { moment: Moment; birthDate: string | null; label?: string; compact?: boolean }) {
  const openEvent = useUI((s) => s.openEvent);
  const photos = moment.photos.slice(0, compact ? 3 : 5);
  const maxEvents = compact ? 4 : 8;
  return (
    <div className="space-y-4">
      <div>
        {label && <p className="text-[11px] font-bold tracking-[0.16em] text-ink-faint uppercase">{label}</p>}
        <h2 className={cn('font-display leading-tight text-ink', compact ? 'text-2xl' : 'text-3xl sm:text-4xl')}>{momentTitle(moment.date, birthDate)}</h2>
        <p className="mt-1 text-[13px] text-ink-faint">
          {capitalize(formatLongDate(moment.date))} · memórias entre {formatShortDate(moment.from, false)} e {formatShortDate(moment.to)}
        </p>
      </div>

      {photos.length > 0 ? (
        <div className={cn('grid gap-2', photos.length === 1 ? 'grid-cols-1' : photos.length === 2 ? 'grid-cols-2' : 'grid-cols-3')}>
          {photos.map((p, i) => (
            <button
              key={p.media.id}
              type="button"
              onClick={() => openEvent(p.event.id)}
              className={cn('overflow-hidden rounded-2xl', !compact && i === 0 && photos.length >= 3 && 'col-span-2 row-span-2')}
              aria-label={`Abrir memória: ${p.event.title}`}
            >
              <MediaImage media={p.media} className={cn('w-full', !compact && i === 0 && photos.length >= 3 ? 'aspect-square' : 'aspect-[4/3]')} showTypeBadge={false} />
            </button>
          ))}
        </div>
      ) : (
        <p className="rounded-2xl border border-dashed border-line-strong px-4 py-5 text-center text-[13px] text-ink-faint">Nenhuma foto registrada nesta época.</p>
      )}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          ['Memórias na época', moment.events.length],
          ['Primeiras vezes', moment.firsts.length],
          ['Palavras até aqui', moment.wordsUntil],
          ['Memórias até aqui', moment.eventsUntil],
        ].map(([l, v]) => (
          <div key={l} className="rounded-2xl border border-line px-3 py-2.5">
            <p className="text-[11.5px] font-semibold text-ink-faint">{l}</p>
            <p className="mt-0.5 text-xl font-semibold text-ink">{(v as number).toLocaleString('pt-BR')}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-2">
        <Measure label="Peso" m={moment.weight} field="weightKg" unit="kg" digits={2} date={moment.date} />
        <Measure label="Comprimento" m={moment.length} field="lengthCm" unit="cm" digits={1} date={moment.date} />
        <Measure label="Perímetro cefálico" m={moment.head} field="headCm" unit="cm" digits={1} date={moment.date} />
      </div>

      {moment.events.length > 0 ? (
        <div>
          <h3 className="mb-1.5 text-[12px] font-bold tracking-[0.12em] text-ink-faint uppercase">O que estava acontecendo</h3>
          <div className="divide-y divide-line rounded-2xl border border-line bg-surface">
            {moment.events.slice(0, maxEvents).map((e) => (
              <EventCard key={e.id} event={e} variant="compact" className="rounded-none first:rounded-t-2xl last:rounded-b-2xl" />
            ))}
          </div>
          {moment.events.length > maxEvents && (
            <p className="mt-1.5 text-xs text-ink-faint">e mais {pluralize(moment.events.length - maxEvents, 'memória', 'memórias')} nesta época.</p>
          )}
        </div>
      ) : (
        <p className="text-[13px] text-ink-faint">Nenhuma memória datada nesta janela.</p>
      )}

      {moment.newWords.length > 0 && (
        <div>
          <h3 className="mb-1.5 text-[12px] font-bold tracking-[0.12em] text-ink-faint uppercase">Palavras que apareceram</h3>
          <div className="flex flex-wrap gap-1.5">
            {moment.newWords.map((w) => (
              <span key={w.id} className="rounded-full border border-line bg-surface px-3 py-1 font-display text-[15px] text-ink">
                {w.word}
              </span>
            ))}
          </div>
        </div>
      )}

      {moment.stories.slice(0, 2).map((s) => (
        <blockquote key={s.id} className="flex gap-2 rounded-2xl bg-lavender/20 px-4 py-3 text-[14px] text-ink">
          <Quote className="mt-0.5 size-4 shrink-0 text-ink-faint" />
          <span>{s.text}</span>
        </blockquote>
      ))}
    </div>
  );
}

export type MomentMode = 'idade' | 'data';

/** Escolha de um momento por idade (meses) ou por data. */
export function MomentPicker({
  value,
  onChange,
  birthDate,
  today,
  mode,
  onModeChange,
  label,
}: {
  value: string;
  onChange: (date: string) => void;
  birthDate: string | null;
  today: string;
  mode: MomentMode;
  onModeChange: (m: MomentMode) => void;
  label: string;
}) {
  const maxMonths = birthDate ? ageAt(birthDate, today).totalMonths : 0;
  const age = birthDate ? ageAt(birthDate, value) : null;
  const months = age && !age.beforeBirth ? age.totalMonths : 0;
  const setMonths = (m: number) => {
    if (!birthDate) return;
    const d = dateAtAge(birthDate, 0, Math.max(0, Math.min(maxMonths, m)));
    onChange(d > today ? today : d);
  };
  const effectiveMode = birthDate ? mode : 'data';
  return (
    <Card className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-ink">{label}</p>
        {birthDate && (
          <Segmented<MomentMode>
            size="sm"
            ariaLabel={`${label}: escolher por`}
            value={effectiveMode}
            onChange={onModeChange}
            options={[
              { value: 'idade', label: 'Idade' },
              { value: 'data', label: 'Data' },
            ]}
          />
        )}
      </div>
      {effectiveMode === 'idade' && birthDate ? (
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" aria-label="Um mês antes" disabled={months <= 0} onClick={() => setMonths(months - 1)} icon={<ChevronLeft className="size-4" />} />
          <div className="flex-1">
            <input
              type="range"
              min={0}
              max={maxMonths}
              step={1}
              value={months}
              onChange={(e) => setMonths(Number(e.target.value))}
              aria-label={`${label}: idade em meses`}
              aria-valuetext={months === 0 ? 'nascimento' : formatMonthsAsAge(months)}
              className="w-full accent-[var(--uv-ink)]"
            />
            <div className="flex justify-between text-[11px] text-ink-faint">
              <span>nascimento</span>
              <span className="font-semibold text-ink">{months === 0 ? 'nascimento' : formatMonthsAsAge(months)}</span>
              <span>hoje</span>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            aria-label="Um mês depois"
            disabled={months >= maxMonths}
            onClick={() => setMonths(months + 1)}
            icon={<ChevronRight className="size-4" />}
          />
        </div>
      ) : (
        <Field label="Data">
          <Input type="date" value={value} max={today} min={birthDate ?? undefined} onChange={(e) => e.target.value && onChange(e.target.value)} />
        </Field>
      )}
      {birthDate && diffDays(birthDate, value) < 0 && <p className="text-xs text-ink-faint">Esta data é anterior ao nascimento.</p>}
    </Card>
  );
}
