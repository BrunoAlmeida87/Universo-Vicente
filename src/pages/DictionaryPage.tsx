import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AudioLines, BookOpen, Laugh, Mic, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge, Button, Card, Chip, Field, Input, Segmented, Select, Switch, Textarea } from '@/components/ui/primitives';
import { Modal } from '@/components/ui/overlay';
import { EmptyState } from '@/components/ui/feedback';
import { AudioPlayer } from '@/components/media/Media';
import { MediaUploader } from '@/components/media/MediaUploader';
import { PeoplePicker } from '@/components/events/EventFormParts';
import { ChartCard, Legend, TooltipBox } from '@/features/dashboard/ChartCard';
import { useChartTheme, type ChartTheme } from '@/features/dashboard/chartTheme';
import { useActivePeople, useBirthDate, usePeopleMap, useToday } from '@/hooks/useAppData';
import { useData } from '@/stores/data';
import { confirmDialog, toast, useUI } from '@/stores/ui';
import { newId, nowISO } from '@/lib/ids';
import { formatShortDate, MONTHS_SHORT_PT } from '@/lib/dates';
import { formatAgeShort, formatMonthsShort, safeAgeAt } from '@/lib/age';
import { pluralize } from '@/lib/text';
import { cn } from '@/lib/cn';
import {
  CONFIRMATION_LABEL,
  confirmationText,
  EMPTY_WORD_FILTER,
  filterWords,
  groupByInitial,
  hasAudio,
  KIND_GROUPS,
  sortChrono,
  WORD_KIND_HINT,
  WORD_KIND_LABEL,
  wordDate,
  wordsByMonth,
  UNSET_CONFIRMATION,
  type Confirmation,
  type WordFilter,
} from '@/lib/words';
import { WORD_CONFIRMATIONS, WORD_KINDS, type Word } from '@/domain/schema';

type View = 'alfabetica' | 'linha' | 'acumulado' | 'nuvem' | 'mensal' | 'audios' | 'engracadas';
const VIEWS: Array<{ value: View; label: string }> = [
  { value: 'alfabetica', label: 'A–Z' },
  { value: 'linha', label: 'Linha do tempo' },
  { value: 'acumulado', label: 'Acumulado' },
  { value: 'nuvem', label: 'Nuvem' },
  { value: 'mensal', label: 'Evolução mensal' },
  { value: 'audios', label: 'Áudios' },
  { value: 'engracadas', label: 'Engraçadas' },
];

const CONFIRMATION_STYLE: Record<Confirmation, string> = {
  confirmada: 'bg-sage/35 text-ink',
  provavel: 'bg-sky/35 text-ink',
  incerta: 'border border-dashed border-line-strong text-ink-soft',
};
const confirmationStyle = (c: Word['confirmation']) => (c ? CONFIRMATION_STYLE[c] : 'border border-line text-ink-faint');

function dateLine(w: Word, birthDate: string | null) {
  const d = wordDate(w);
  if (!d) return 'Sem data';
  const age = safeAgeAt(birthDate, d);
  return `${formatShortDate(d)}${age && !age.beforeBirth ? ` · ${formatAgeShort(age)}` : ''}`;
}

/* ------------------------------------------------------------------ */
/* Cartão e detalhe                                                    */
/* ------------------------------------------------------------------ */

function WordCard({ w, onOpen, birthDate }: { w: Word; onOpen: (w: Word) => void; birthDate: string | null }) {
  return (
    <button
      type="button"
      onClick={() => onOpen(w)}
      className="group flex w-full flex-col gap-1.5 rounded-2xl border border-line bg-surface px-4 py-3 text-left shadow-soft transition-all hover:-translate-y-0.5 hover:border-line-strong focus-visible:outline-2"
    >
      <span className="flex items-start justify-between gap-2">
        <span className="min-w-0">
          <span className="block truncate font-display text-xl leading-tight text-ink">{w.word}</span>
          {w.pronunciation && w.pronunciation !== w.word && <span className="block truncate text-[13px] text-ink-soft">diz “{w.pronunciation}”</span>}
        </span>
        <span className="flex shrink-0 items-center gap-1 text-ink-faint">
          {w.isFunny && <Laugh className="size-4" aria-label="Engraçada" />}
          {hasAudio(w) && <AudioLines className="size-4" aria-label="Tem áudio" />}
        </span>
      </span>
      <span className="flex flex-wrap items-center gap-1.5">
        <Badge>{WORD_KIND_LABEL[w.kind]}</Badge>
        <span className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold', confirmationStyle(w.confirmation))}>
          {confirmationText(w.confirmation)}
        </span>
      </span>
      <span className="text-[12px] text-ink-faint">{dateLine(w, birthDate)}</span>
    </button>
  );
}

function WordDetail({ word, onClose, onEdit }: { word: Word | null; onClose: () => void; onEdit: (w: Word) => void }) {
  const birthDate = useBirthDate();
  const people = usePeopleMap();
  const softDelete = useData((s) => s.softDelete);
  const restore = useData((s) => s.restore);
  const openEvent = useUI((s) => s.openEvent);
  const events = useData((s) => s.events);
  if (!word) return null;
  const linked = word.eventId ? events.find((e) => e.id === word.eventId && !e.deletedAt) : null;
  const attemptAge = safeAgeAt(birthDate, word.firstAttemptDate);
  const confirmedAge = safeAgeAt(birthDate, word.firstConfirmedDate);
  const recordedAge = safeAgeAt(birthDate, word.recordedDate);
  const remove = async () => {
    const ok = await confirmDialog({
      title: `Excluir “${word.word}”?`,
      description: 'A palavra vai para a lixeira (Backup e dados) e pode ser restaurada.',
      confirmLabel: 'Excluir',
      tone: 'danger',
    });
    if (!ok) return;
    await softDelete('words', word.id);
    onClose();
    toast({ kind: 'success', title: 'Palavra excluída', action: { label: 'Desfazer', onClick: () => void restore('words', word.id) } });
  };
  const rows: Array<[string, string | null]> = [
    [
      'Primeira tentativa',
      word.firstAttemptDate ? `${formatShortDate(word.firstAttemptDate)}${attemptAge && !attemptAge.beforeBirth ? ` · ${formatAgeShort(attemptAge)}` : ''}` : null,
    ],
    ['Data do registro', word.recordedDate ? `${formatShortDate(word.recordedDate)}${recordedAge && !recordedAge.beforeBirth ? ` · ${formatAgeShort(recordedAge)}` : ''}` : null],
    [
      'Confirmada em',
      word.firstConfirmedDate ? `${formatShortDate(word.firstConfirmedDate)}${confirmedAge && !confirmedAge.beforeBirth ? ` · ${formatAgeShort(confirmedAge)}` : ''}` : null,
    ],
    ['Significado', word.meaning || null],
    ['Contexto', word.context || null],
    [
      'Disse para',
      word.saidTo
        .map((id) => people.get(id)?.nickname || people.get(id)?.name)
        .filter(Boolean)
        .join(', ') || null,
    ],
    ['Observações', word.notes || null],
  ];
  return (
    <Modal
      open={!!word}
      onClose={onClose}
      title={word.word}
      description={word.pronunciation && word.pronunciation !== word.word ? `Como ele diz: “${word.pronunciation}”` : undefined}
      footer={
        <>
          <Button variant="ghost" icon={<Trash2 className="size-4" />} onClick={() => void remove()}>
            Excluir
          </Button>
          <Button variant="primary" icon={<Pencil className="size-4" />} onClick={() => onEdit(word)}>
            Editar
          </Button>
        </>
      }
    >
      <div className="flex flex-wrap gap-1.5">
        <Badge>{WORD_KIND_LABEL[word.kind]}</Badge>
        <span className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold', confirmationStyle(word.confirmation))}>
          {confirmationText(word.confirmation)}
        </span>
        {word.isFunny && <Badge>Engraçada</Badge>}
        {word.tags.map((t) => (
          <Badge key={t}>#{t}</Badge>
        ))}
        {word.isDemo && <Badge>Fictícia (demonstração)</Badge>}
      </div>
      <p className="mt-2 text-[13px] text-ink-faint">{WORD_KIND_HINT[word.kind]}</p>
      <dl className="mt-4 grid gap-x-4 gap-y-2.5 text-sm sm:grid-cols-[150px_1fr]">
        {rows
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="font-semibold text-ink-soft">{k}</dt>
              <dd className="text-ink">{v}</dd>
            </div>
          ))}
      </dl>
      {word.media.filter((m) => m.type === 'audio').length > 0 && (
        <div className="mt-4 space-y-2">
          {word.media
            .filter((m) => m.type === 'audio')
            .map((m) => (
              <AudioPlayer key={m.id} media={m} />
            ))}
        </div>
      )}
      {linked && (
        <Button className="mt-4" variant="subtle" icon={<BookOpen className="size-4" />} onClick={() => openEvent(linked.id)}>
          Ver memória: {linked.title}
        </Button>
      )}
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Formulário                                                          */
/* ------------------------------------------------------------------ */

function WordForm({ open, initial, onClose }: { open: boolean; initial: Word | null; onClose: () => void }) {
  const today = useToday();
  const birthDate = useBirthDate();
  const people = useActivePeople();
  const upsert = useData((s) => s.upsert);
  const isDemo = useData((s) => s.isDemo);
  const words = useData((s) => s.words);
  const blank = (): Word => ({
    id: '',
    word: '',
    pronunciation: '',
    kind: 'palavra',
    confirmation: 'provavel',
    firstAttemptDate: today,
    firstConfirmedDate: null,
    recordedDate: null,
    meaning: '',
    context: '',
    saidTo: [],
    media: [],
    notes: '',
    isFunny: false,
    eventId: null,
    tags: [],
    isDemo,
    deletedAt: null,
    createdAt: null,
    updatedAt: null,
  });
  const [w, setW] = useState<Word>(blank);
  const [tagsText, setTagsText] = useState('');
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setW(initial ?? blank());
    setTagsText((initial?.tags ?? []).join(', '));
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial]);
  const set = <K extends keyof Word>(k: K, v: Word[K]) => setW((s) => ({ ...s, [k]: v }));
  const duplicate = w.word.trim() && words.find((x) => !x.deletedAt && x.id !== w.id && x.word.trim().toLocaleLowerCase('pt-BR') === w.word.trim().toLocaleLowerCase('pt-BR'));

  const save = async () => {
    if (!w.word.trim()) return setError('Escreva a palavra (como é na língua) ou o som.');
    for (const d of [w.firstAttemptDate, w.firstConfirmedDate]) {
      if (d && d > today) return setError('As datas não podem estar no futuro.');
      if (d && birthDate && d < birthDate) return setError('As datas não podem ser anteriores ao nascimento.');
    }
    if (w.firstAttemptDate && w.firstConfirmedDate && w.firstConfirmedDate < w.firstAttemptDate) return setError('A confirmação não pode ser anterior à primeira tentativa.');
    const now = nowISO();
    await upsert('words', { ...w, id: w.id || newId('word'), word: w.word.trim(), pronunciation: w.pronunciation.trim(), createdAt: w.createdAt ?? now, updatedAt: now });
    toast({ kind: 'success', title: initial ? 'Palavra atualizada' : 'Palavra adicionada ao dicionário' });
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={initial ? 'Editar palavra' : 'Nova palavra'}
      description="Registre do jeito que ele fala. Só a palavra é obrigatória."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void save()}>
            Salvar
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Palavra ou som" hint={duplicate ? `Já existe “${duplicate.word}” no dicionário.` : 'Como se escreve (ex.: “água”).'}>
          <Input value={w.word} onChange={(e) => set('word', e.target.value)} autoFocus />
        </Field>
        <Field label="Como ele diz" optional hint="Ex.: “aba”.">
          <Input value={w.pronunciation} onChange={(e) => set('pronunciation', e.target.value)} />
        </Field>
        <Field label="Tipo" hint={WORD_KIND_HINT[w.kind]}>
          <Select value={w.kind} onChange={(e) => set('kind', e.target.value as Word['kind'])}>
            {WORD_KINDS.map((k) => (
              <option key={k} value={k}>
                {WORD_KIND_LABEL[k]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Certeza" hint="Incerta: pode ter sido coincidência. Confirmada: usou com intenção mais de uma vez.">
          <Select value={w.confirmation ?? ''} onChange={(e) => set('confirmation', (e.target.value || null) as Word['confirmation'])}>
            <option value="">Não informada</option>
            {WORD_CONFIRMATIONS.map((c) => (
              <option key={c} value={c}>
                {CONFIRMATION_LABEL[c]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Primeira tentativa" optional>
          <Input type="date" value={w.firstAttemptDate ?? ''} max={today} onChange={(e) => set('firstAttemptDate', e.target.value || null)} />
        </Field>
        <Field label="Confirmada em" optional>
          <Input type="date" value={w.firstConfirmedDate ?? ''} max={today} onChange={(e) => set('firstConfirmedDate', e.target.value || null)} />
        </Field>
        {(w.recordedDate || w.eventId) && (
          <Field label="Data do registro" optional hint="Quando a família anotou ter ouvido (ex.: a data da memória vinculada). Não conta como tentativa nem confirmação.">
            <Input type="date" value={w.recordedDate ?? ''} max={today} onChange={(e) => set('recordedDate', e.target.value || null)} />
          </Field>
        )}
        <Field label="Etiquetas" optional hint="Separe por vírgulas. Ex.: chamado, música.">
          <Input
            value={tagsText}
            onChange={(e) => {
              setTagsText(e.target.value);
              set(
                'tags',
                e.target.value
                  .split(',')
                  .map((t) => t.trim())
                  .filter(Boolean),
              );
            }}
          />
        </Field>
        <Field label="Significado" optional hint="O que ele quer dizer com isso.">
          <Input value={w.meaning} onChange={(e) => set('meaning', e.target.value)} />
        </Field>
        <Field label="Contexto" optional hint="Onde, com quem, o que estava acontecendo.">
          <Input value={w.context} onChange={(e) => set('context', e.target.value)} />
        </Field>
        <div className="sm:col-span-2">
          <PeoplePicker people={people} value={w.saidTo} onChange={(ids) => set('saidTo', ids)} label="Disse para" />
        </div>
        <Field label="Observações" optional className="sm:col-span-2">
          <Textarea rows={2} value={w.notes} onChange={(e) => set('notes', e.target.value)} />
        </Field>
        <div className="sm:col-span-2">
          <Switch checked={w.isFunny} onChange={(v) => set('isFunny', v)} label="Expressão engraçada" description="Aparece na seção “Engraçadas”." />
        </div>
        <div className="sm:col-span-2">
          <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-ink">
            <Mic className="size-4" /> Áudio
          </p>
          <MediaUploader value={w.media} onChange={(m) => set('media', m)} accept="audio/*" compact />
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm font-semibold text-terracotta-deep dark:text-terracotta">
          {error}
        </p>
      )}
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Visualizações                                                       */
/* ------------------------------------------------------------------ */

function Alphabetical({ words, onOpen, birthDate }: { words: Word[]; onOpen: (w: Word) => void; birthDate: string | null }) {
  const groups = groupByInitial(words);
  return (
    <div>
      <nav aria-label="Letras" className="sticky top-16 z-10 -mx-1 mb-4 flex flex-wrap gap-1 bg-bg/85 px-1 py-2 backdrop-blur lg:top-20">
        {groups.map((g) => (
          <button
            key={g.letter}
            type="button"
            onClick={() => document.getElementById(`letra-${g.letter}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            className="flex size-8 items-center justify-center rounded-full border border-line bg-surface text-[13px] font-semibold text-ink-soft hover:border-line-strong hover:text-ink"
            aria-label={`Ir para a letra ${g.letter}`}
          >
            {g.letter}
          </button>
        ))}
      </nav>
      <div className="space-y-6">
        {groups.map((g) => (
          <section key={g.letter} id={`letra-${g.letter}`} aria-labelledby={`h-letra-${g.letter}`} className="scroll-mt-36">
            <h2 id={`h-letra-${g.letter}`} className="mb-2 font-display text-2xl text-ink">
              {g.letter} <span className="align-middle text-sm font-normal text-ink-faint">{g.words.length}</span>
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {g.words.map((w) => (
                <WordCard key={w.id} w={w} onOpen={onOpen} birthDate={birthDate} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

function Chronological({ words, onOpen, birthDate }: { words: Word[]; onOpen: (w: Word) => void; birthDate: string | null }) {
  const sorted = sortChrono(words);
  const groups: Array<{ key: string; label: string; words: Word[] }> = [];
  for (const w of sorted) {
    const d = wordDate(w);
    const age = safeAgeAt(birthDate, d);
    const key = !d ? 'sem-data' : age && !age.beforeBirth ? `a${age.totalMonths}` : d.slice(0, 7);
    const label = !d
      ? 'Sem data'
      : age && !age.beforeBirth
        ? age.totalMonths === 0
          ? 'Primeiro mês'
          : `Com ${formatMonthsShort(age.totalMonths)}`
        : `${MONTHS_SHORT_PT[Number(d.slice(5, 7)) - 1]}/${d.slice(0, 4)}`;
    const last = groups.at(-1);
    if (last?.key === key) last.words.push(w);
    else groups.push({ key, label, words: [w] });
  }
  return (
    <ol className="relative space-y-6 border-l border-line pl-6">
      {groups.map((g) => (
        <li key={g.key} className="relative">
          <span aria-hidden className="absolute top-1.5 -left-[29.5px] size-2.5 rounded-full border-2 border-bg bg-ink" />
          <h2 className="mb-2 text-[12px] font-bold tracking-[0.12em] text-ink-faint uppercase">{g.label}</h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {g.words.map((w) => (
              <WordCard key={w.id} w={w} onOpen={onOpen} birthDate={birthDate} />
            ))}
          </div>
        </li>
      ))}
    </ol>
  );
}

function monthLabel(r: { ageMonth: number | null; key: string }) {
  if (r.ageMonth !== null) return r.ageMonth === 0 ? '0m' : formatMonthsShort(r.ageMonth);
  const [y, m] = r.key.split('-').map(Number);
  return `${MONTHS_SHORT_PT[m - 1]}/${String(y).slice(2)}`;
}

function CumulativeChart({ words, birthDate, theme }: { words: Word[]; birthDate: string | null; theme: ChartTheme }) {
  const { rows, undated } = wordsByMonth(words, birthDate);
  const data = rows.map((r) => ({ ...r, label: monthLabel(r) }));
  const last = data.at(-1);
  return (
    <ChartCard
      theme={theme}
      title="Dicionário acumulado"
      description={`Total de entradas registradas até cada ${birthDate ? 'mês de vida' : 'mês'}.${undated ? ` ${pluralize(undated, 'entrada sem data fica', 'entradas sem data ficam')} de fora.` : ''}`}
      table={{ columns: [birthDate ? 'Idade' : 'Mês', 'Todas as entradas', 'Confirmadas'], rows: data.map((d) => [d.label, d.cumulative, d.cumulativeConfirmed]) }}
      legend={
        <Legend
          items={[
            { id: 'all', label: 'Todas as entradas', color: theme.series[0], shape: 'line' },
            { id: 'conf', label: 'Confirmadas', color: theme.series[1], shape: 'line' },
          ]}
        />
      }
      footer="Mostra quanto foi anotado — não mede vocabulário nem compara com outras crianças."
    >
      <div className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={theme.grid} />
            <XAxis dataKey="label" tick={{ fill: theme.textSoft, fontSize: 11 }} tickLine={false} axisLine={{ stroke: theme.axis }} interval="preserveStartEnd" minTickGap={24} />
            <YAxis allowDecimals={false} tick={{ fill: theme.textSoft, fontSize: 11 }} tickLine={false} axisLine={false} width={40} />
            <Tooltip
              cursor={{ stroke: theme.axis, strokeWidth: 1 }}
              content={({ active, payload }) => {
                const d = active ? (payload?.[0]?.payload as (typeof data)[number] | undefined) : undefined;
                return d ? (
                  <TooltipBox
                    title={birthDate ? `Até ${d.label} de idade` : `Até ${d.label}`}
                    rows={[
                      { label: 'entradas', value: d.cumulative, color: theme.series[0] },
                      { label: 'confirmadas', value: d.cumulativeConfirmed, color: theme.series[1] },
                    ]}
                  />
                ) : null;
              }}
            />
            <Line
              type="monotone"
              dataKey="cumulative"
              stroke={theme.series[0]}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, stroke: theme.surface, strokeWidth: 2 }}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="cumulativeConfirmed"
              stroke={theme.series[1]}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, stroke: theme.surface, strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      {last && (
        <p className="mt-2 text-xs text-ink-faint">
          {pluralize(last.cumulative, 'entrada', 'entradas')}, {pluralize(last.cumulativeConfirmed, 'confirmada', 'confirmadas')}.
        </p>
      )}
    </ChartCard>
  );
}

function MonthlyChart({ words, birthDate, theme }: { words: Word[]; birthDate: string | null; theme: ChartTheme }) {
  const { rows } = wordsByMonth(words, birthDate);
  const data = rows.map((r) => ({ label: monthLabel(r), ...r.byGroup, total: r.total }));
  const groups = KIND_GROUPS.map((g, i) => ({ ...g, color: theme.series[i] }));
  return (
    <ChartCard
      theme={theme}
      title="Novas entradas por mês"
      description={`Quantas entradas de cada tipo foram registradas em cada ${birthDate ? 'mês de vida' : 'mês'}.`}
      table={{ columns: [birthDate ? 'Idade' : 'Mês', ...groups.map((g) => g.label), 'Total'], rows: data.map((d) => [d.label, ...groups.map((g) => d[g.id]), d.total]) }}
      legend={<Legend items={groups.map((g) => ({ id: g.id, label: g.label, color: g.color }))} />}
    >
      <div className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 4, left: -8, bottom: 0 }} barCategoryGap={2}>
            <CartesianGrid vertical={false} stroke={theme.grid} />
            <XAxis dataKey="label" tick={{ fill: theme.textSoft, fontSize: 11 }} tickLine={false} axisLine={{ stroke: theme.axis }} interval="preserveStartEnd" minTickGap={18} />
            <YAxis allowDecimals={false} tick={{ fill: theme.textSoft, fontSize: 11 }} tickLine={false} axisLine={false} width={40} />
            <Tooltip
              cursor={{ fill: theme.grid, opacity: 0.5 }}
              content={({ active, payload }) => {
                const d = active ? (payload?.[0]?.payload as (typeof data)[number] | undefined) : undefined;
                if (!d) return null;
                const rowsTip = groups.map((g) => ({ label: g.label, value: d[g.id], color: g.color })).filter((r) => r.value > 0);
                return <TooltipBox title={birthDate ? `Com ${d.label}` : d.label} rows={rowsTip.length ? rowsTip.reverse() : [{ label: 'entradas', value: 0 }]} />;
              }}
            />
            {groups.map((g, i) => (
              <Bar
                key={g.id}
                dataKey={g.id}
                stackId="k"
                fill={g.color}
                maxBarSize={24}
                stroke={theme.surface}
                strokeWidth={1}
                radius={i === groups.length - 1 ? [4, 4, 0, 0] : undefined}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

const CLOUD_SIZE: Record<Word['kind'], number> = { balbucio: 15, vocalizacao: 15, imitacao: 17, tentativa: 17, palavra: 23, expressao: 27, frase: 30 };
const CLOUD_OPACITY: Record<Confirmation, number> = { incerta: 0.6, provavel: 0.82, confirmada: 1 };

function Cloud({ words, onOpen }: { words: Word[]; onOpen: (w: Word) => void }) {
  // Ordem determinística, embaralhada pelo id, para a nuvem não seguir o alfabeto.
  const shuffled = useMemo(() => words.slice().sort((a, b) => hash(a.id) - hash(b.id)), [words]);
  return (
    <Card className="p-5 sm:p-8">
      <p className="mb-5 text-[13px] text-ink-faint">
        O tamanho indica o tipo (sons menores, frases maiores) e a intensidade indica a certeza do registro. Não representa frequência de uso.
      </p>
      <ul className="flex flex-wrap items-baseline justify-center gap-x-5 gap-y-3">
        {shuffled.map((w) => (
          <li key={w.id}>
            <button
              type="button"
              onClick={() => onOpen(w)}
              className={cn(
                'rounded-lg px-1 leading-tight text-ink transition-colors hover:text-sky-deep',
                w.kind === 'palavra' || w.kind === 'expressao' || w.kind === 'frase' ? 'font-display' : 'font-medium italic',
              )}
              style={{ fontSize: CLOUD_SIZE[w.kind], opacity: w.confirmation ? CLOUD_OPACITY[w.confirmation] : 0.82 }}
              title={`${WORD_KIND_LABEL[w.kind]} · ${confirmationText(w.confirmation)}`}
            >
              {w.word}
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function Audios({ words, onOpen, birthDate }: { words: Word[]; onOpen: (w: Word) => void; birthDate: string | null }) {
  const list = sortChrono(words.filter(hasAudio));
  if (!list.length) return <EmptyState kind="words" title="Nenhum áudio ainda" description="Grave ou anexe um áudio ao editar uma palavra." />;
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {list.map((w) => (
        <Card key={w.id} className="flex flex-col gap-2 p-4">
          <div className="flex items-start justify-between gap-2">
            <button type="button" onClick={() => onOpen(w)} className="min-w-0 text-left">
              <span className="block truncate font-display text-xl text-ink hover:underline">{w.word}</span>
              <span className="block text-[12px] text-ink-faint">{dateLine(w, birthDate)}</span>
            </button>
            <Badge>{WORD_KIND_LABEL[w.kind]}</Badge>
          </div>
          {w.media
            .filter((m) => m.type === 'audio')
            .map((m) => (
              <AudioPlayer key={m.id} media={m} compact />
            ))}
        </Card>
      ))}
    </div>
  );
}

function Funny({ words, onOpen, birthDate }: { words: Word[]; onOpen: (w: Word) => void; birthDate: string | null }) {
  const list = sortChrono(words.filter((w) => w.isFunny));
  if (!list.length) return <EmptyState kind="words" title="Nenhuma expressão engraçada marcada" description="Marque “Expressão engraçada” ao registrar ou editar uma palavra." />;
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {list.map((w) => (
        <button
          key={w.id}
          type="button"
          onClick={() => onOpen(w)}
          className="rounded-[24px] border border-line bg-surface p-5 text-left shadow-soft transition-all hover:-translate-y-0.5 hover:border-line-strong"
        >
          <span className="block font-display text-3xl leading-tight text-ink">“{w.pronunciation || w.word}”</span>
          {w.pronunciation && w.pronunciation !== w.word && <span className="mt-1 block text-sm text-ink-soft">= {w.word}</span>}
          {(w.meaning || w.context) && <span className="mt-3 block text-[13.5px] text-ink-soft">{w.meaning || w.context}</span>}
          <span className="mt-3 block text-[12px] text-ink-faint">{dateLine(w, birthDate)}</span>
        </button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Página                                                              */
/* ------------------------------------------------------------------ */

export default function DictionaryPage() {
  const allWords = useData((s) => s.words);
  const birthDate = useBirthDate();
  const theme = useChartTheme();
  const [params, setParams] = useSearchParams();
  const view = (VIEWS.some((v) => v.value === params.get('v')) ? params.get('v') : 'alfabetica') as View;
  const setView = (v: View) => setParams((p) => (v === 'alfabetica' ? (p.delete('v'), p) : (p.set('v', v), p)), { replace: true });
  const [filter, setFilter] = useState<WordFilter>(() => ({ ...EMPTY_WORD_FILTER, text: params.get('q') ?? '' }));
  const [opened, setOpened] = useState<Word | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Word | null>(null);

  const active = useMemo(() => allWords.filter((w) => !w.deletedAt), [allWords]);
  const words = useMemo(() => filterWords(active, filter), [active, filter]);
  const openedLive = opened ? (active.find((w) => w.id === opened.id) ?? null) : null;
  const filtering = filter.text || filter.kinds.length || filter.confirmations.length || filter.funnyOnly || filter.audioOnly;
  const kindCounts = useMemo(() => {
    const base = filterWords(active, { ...filter, kinds: [] });
    return Object.fromEntries(WORD_KINDS.map((k) => [k, base.filter((w) => w.kind === k).length])) as Record<Word['kind'], number>;
  }, [active, filter]);

  const openNew = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const edit = (w: Word) => {
    setOpened(null);
    setEditing(w);
    setFormOpen(true);
  };

  const stats = [
    { label: 'Entradas', value: active.length },
    { label: 'Palavras confirmadas', value: active.filter((w) => w.kind === 'palavra' && w.confirmation === 'confirmada').length },
    { label: 'Expressões e frases', value: active.filter((w) => w.kind === 'expressao' || w.kind === 'frase').length },
    { label: 'Com áudio', value: active.filter(hasAudio).length },
  ];

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Vicente"
        title="Dicionário"
        description="Cada som, tentativa, palavra e frase — do jeito que ele fala, com a data em que apareceu."
        actions={
          <Button variant="primary" icon={<Plus className="size-4" />} onClick={openNew}>
            Nova palavra
          </Button>
        }
      />
      <div className="space-y-5 px-4 sm:px-6 lg:px-10">
        {!active.length ? (
          <EmptyState
            kind="words"
            title="O dicionário está vazio"
            description="Comece pelos primeiros sons: balbucios e vocalizações também entram aqui."
            action={
              <Button variant="primary" icon={<Plus className="size-4" />} onClick={openNew}>
                Registrar a primeira
              </Button>
            }
          />
        ) : (
          <>
            <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Resumo do dicionário">
              {stats.map((s) => (
                <Card key={s.label} className="p-4">
                  <p className="text-[12.5px] font-semibold text-ink-faint">{s.label}</p>
                  <p className="mt-1 text-[26px] leading-none font-semibold text-ink">{s.value.toLocaleString('pt-BR')}</p>
                </Card>
              ))}
            </section>

            <Card className="space-y-3 p-4">
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative min-w-56 flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-faint" />
                  <Input
                    className="pl-9"
                    value={filter.text}
                    onChange={(e) => setFilter((f) => ({ ...f, text: e.target.value }))}
                    placeholder="Buscar palavra, pronúncia ou significado (sem acentos)"
                    aria-label="Buscar no dicionário"
                  />
                </div>
                <div className="w-full shrink-0 sm:w-48">
                  <Select
                    aria-label="Certeza"
                    value={filter.confirmations[0] ?? ''}
                    onChange={(e) => setFilter((f) => ({ ...f, confirmations: e.target.value ? [e.target.value as WordFilter['confirmations'][number]] : [] }))}
                  >
                    <option value="">Qualquer certeza</option>
                    {active.some((w) => w.confirmation === null) && <option value={UNSET_CONFIRMATION}>Não informada</option>}
                    {WORD_CONFIRMATIONS.map((c) => (
                      <option key={c} value={c}>
                        {CONFIRMATION_LABEL[c]}
                      </option>
                    ))}
                  </Select>
                </div>
                <Chip active={filter.funnyOnly} onClick={() => setFilter((f) => ({ ...f, funnyOnly: !f.funnyOnly }))}>
                  Engraçadas
                </Chip>
                <Chip active={filter.audioOnly} onClick={() => setFilter((f) => ({ ...f, audioOnly: !f.audioOnly }))}>
                  Com áudio
                </Chip>
                {filtering ? (
                  <Button variant="ghost" size="sm" icon={<X className="size-4" />} onClick={() => setFilter(EMPTY_WORD_FILTER)}>
                    Limpar
                  </Button>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Tipos">
                {WORD_KINDS.map((k) => (
                  <Chip
                    key={k}
                    active={filter.kinds.includes(k)}
                    count={kindCounts[k]}
                    onClick={() => setFilter((f) => ({ ...f, kinds: f.kinds.includes(k) ? f.kinds.filter((x) => x !== k) : [...f.kinds, k] }))}
                  >
                    {WORD_KIND_LABEL[k]}
                  </Chip>
                ))}
              </div>
            </Card>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <Segmented<View> ariaLabel="Visualização do dicionário" value={view} onChange={setView} options={VIEWS} />
              <p className="text-[13px] text-ink-faint" aria-live="polite">
                {filtering ? `${pluralize(words.length, 'entrada', 'entradas')} de ${active.length}` : pluralize(words.length, 'entrada', 'entradas')}
              </p>
            </div>

            {words.length === 0 ? (
              <EmptyState
                kind="words"
                title="Nada encontrado"
                description="Ajuste a busca ou os filtros."
                action={<Button onClick={() => setFilter(EMPTY_WORD_FILTER)}>Limpar filtros</Button>}
              />
            ) : view === 'alfabetica' ? (
              <Alphabetical words={words} onOpen={setOpened} birthDate={birthDate} />
            ) : view === 'linha' ? (
              <Chronological words={words} onOpen={setOpened} birthDate={birthDate} />
            ) : view === 'acumulado' ? (
              <CumulativeChart words={words} birthDate={birthDate} theme={theme} />
            ) : view === 'nuvem' ? (
              <Cloud words={words} onOpen={setOpened} />
            ) : view === 'mensal' ? (
              <MonthlyChart words={words} birthDate={birthDate} theme={theme} />
            ) : view === 'audios' ? (
              <Audios words={words} onOpen={setOpened} birthDate={birthDate} />
            ) : (
              <Funny words={words} onOpen={setOpened} birthDate={birthDate} />
            )}
          </>
        )}
      </div>
      <WordDetail word={openedLive} onClose={() => setOpened(null)} onEdit={edit} />
      <WordForm open={formOpen} initial={editing} onClose={() => setFormOpen(false)} />
    </div>
  );
}
