/**
 * Peças reutilizáveis do formulário de memórias: campo de data com precisão,
 * seletores de categorias e pessoas (com criação imediata), entrada de etiquetas
 * e seletor de memórias relacionadas.
 */
import { useId, useMemo, useState, type KeyboardEvent } from 'react';
import { Check, Plus, Search, X } from 'lucide-react';
import { Button, Chip, Field, Input, Select } from '@/components/ui/primitives';
import { CategoryIcon } from '@/components/ui/icons';
import { Avatar } from '@/components/media/Media';
import { useData } from '@/stores/data';
import { toast } from '@/stores/ui';
import { CATEGORY_PALETTE } from '@/domain/categories';
import { DATE_PRECISION_LABELS, RELATION_OPTIONS, relationLabel } from '@/domain/labels';
import { categorySchema, DATE_PRECISIONS, personSchema, type Category, type DatePrecision, type MemoryEvent, type Person } from '@/domain/schema';
import { isValidISODate } from '@/lib/dates';
import { matchesQuery, normalizeText, slugify } from '@/lib/text';
import { formatEventDate } from '@/domain/events';
import { nowISO } from '@/lib/ids';
import { cn } from '@/lib/cn';

/* -------------------------------------------------------------------------- */
/* Data com precisão                                                           */
/* -------------------------------------------------------------------------- */

export interface DateValue {
  date: string | null;
  datePrecision: DatePrecision;
  dateEnd: string | null;
}

const PRECISION_HELP: Record<DatePrecision, string> = {
  exact: 'Dia exato conhecido.',
  approximate: 'Dia aproximado — exibido como “por volta de”.',
  month: 'Só o mês é conhecido.',
  year: 'Só o ano é conhecido.',
  range: 'Aconteceu ao longo de um período.',
  unknown: 'Sem data confirmada. Informe uma estimativa de mês, se houver, ou deixe em branco.',
};

export function DateField({ value, onChange, error }: { value: DateValue; onChange: (v: DateValue) => void; error?: string | null }) {
  const id = useId();
  const set = (p: Partial<DateValue>) => onChange({ ...value, ...p });
  const month = value.date ? value.date.slice(0, 7) : '';
  const year = value.date ? value.date.slice(0, 4) : '';

  const changePrecision = (p: DatePrecision) => {
    let date = value.date;
    if (date && (p === 'month' || p === 'unknown')) date = `${date.slice(0, 7)}-01`;
    if (date && p === 'year') date = `${date.slice(0, 4)}-01-01`;
    onChange({ date, datePrecision: p, dateEnd: p === 'range' ? value.dateEnd : null });
  };

  return (
    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
      <Field label="Precisão da data" htmlFor={`${id}-p`} hint={PRECISION_HELP[value.datePrecision]}>
        <Select id={`${id}-p`} value={value.datePrecision} onChange={(e) => changePrecision(e.target.value as DatePrecision)}>
          {DATE_PRECISIONS.map((p) => (
            <option key={p} value={p}>
              {DATE_PRECISION_LABELS[p]}
            </option>
          ))}
        </Select>
      </Field>
      <div>
        {(value.datePrecision === 'exact' || value.datePrecision === 'approximate') && (
          <Field label="Data" htmlFor={`${id}-d`} error={error}>
            <Input id={`${id}-d`} type="date" value={value.date ?? ''} min="1900-01-01" max="2200-12-31" onChange={(e) => set({ date: e.target.value || null })} />
          </Field>
        )}
        {value.datePrecision === 'month' && (
          <Field label="Mês" htmlFor={`${id}-m`} error={error}>
            <Input id={`${id}-m`} type="month" value={month} onChange={(e) => set({ date: e.target.value ? `${e.target.value}-01` : null })} />
          </Field>
        )}
        {value.datePrecision === 'unknown' && (
          <Field label="Estimativa (opcional)" htmlFor={`${id}-u`} error={error} optional>
            <Input id={`${id}-u`} type="month" value={month} onChange={(e) => set({ date: e.target.value ? `${e.target.value}-01` : null })} />
          </Field>
        )}
        {value.datePrecision === 'year' && (
          <Field label="Ano" htmlFor={`${id}-y`} error={error}>
            <Input
              id={`${id}-y`}
              type="number"
              inputMode="numeric"
              min={1900}
              max={2200}
              value={year}
              onChange={(e) => {
                const y = e.target.value;
                set({ date: /^\d{4}$/.test(y) ? `${y}-01-01` : null });
              }}
            />
          </Field>
        )}
        {value.datePrecision === 'range' && (
          <div className="grid grid-cols-2 gap-2">
            <Field label="Início" htmlFor={`${id}-r1`} error={error}>
              <Input id={`${id}-r1`} type="date" value={value.date ?? ''} onChange={(e) => set({ date: e.target.value || null })} />
            </Field>
            <Field label="Fim" htmlFor={`${id}-r2`} optional>
              <Input id={`${id}-r2`} type="date" value={value.dateEnd ?? ''} min={value.date ?? undefined} onChange={(e) => set({ dateEnd: e.target.value || null })} />
            </Field>
          </div>
        )}
        {value.date && isValidISODate(value.date) && <p className="mt-1.5 text-xs text-ink-faint">Será exibido como: {formatEventDate(value)}</p>}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Entrada de etiquetas                                                         */
/* -------------------------------------------------------------------------- */

export function ChipInput({
  value,
  onChange,
  suggestions = [],
  placeholder,
  label,
  id,
}: {
  value: string[];
  onChange: (v: string[]) => void;
  suggestions?: string[];
  placeholder?: string;
  label: string;
  id?: string;
}) {
  const [text, setText] = useState('');
  const listId = useId();
  const add = (raw: string) => {
    const t = raw.trim().replace(/^#/, '');
    if (!t) return;
    if (value.some((v) => normalizeText(v) === normalizeText(t))) {
      setText('');
      return;
    }
    onChange([...value, t]);
    setText('');
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      add(text);
    } else if (e.key === 'Backspace' && !text && value.length) {
      onChange(value.slice(0, -1));
    }
  };
  const remaining = suggestions.filter((s) => !value.some((v) => normalizeText(v) === normalizeText(s)));
  return (
    <div>
      <div className="flex min-h-11 flex-wrap items-center gap-1.5 rounded-2xl border border-line bg-surface px-2 py-1.5 focus-within:border-line-strong focus-within:ring-2 focus-within:ring-focus/40">
        {value.map((v) => (
          <Chip key={v} active onRemove={() => onChange(value.filter((x) => x !== v))}>
            {v}
          </Chip>
        ))}
        <input
          id={id}
          aria-label={label}
          list={remaining.length ? listId : undefined}
          className="min-w-[8rem] flex-1 bg-transparent px-1.5 py-1 text-sm text-ink outline-none placeholder:text-ink-faint"
          value={text}
          placeholder={value.length ? '' : placeholder}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKey}
          onBlur={() => add(text)}
        />
        {remaining.length > 0 && (
          <datalist id={listId}>
            {remaining.slice(0, 50).map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        )}
      </div>
      {remaining.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {remaining.slice(0, 8).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => add(s)}
              className="rounded-full border border-dashed border-line-strong px-2.5 py-0.5 text-xs text-ink-soft hover:border-ink-faint hover:text-ink"
            >
              + {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Categorias                                                                   */
/* -------------------------------------------------------------------------- */

export function CategoryPicker({
  categories,
  value,
  primary,
  onChange,
}: {
  categories: Category[];
  value: string[];
  primary: string | null;
  onChange: (ids: string[], primary: string | null) => void;
}) {
  const upsert = useData((s) => s.upsert);
  const all = useData((s) => s.categories);
  const [creating, setCreating] = useState(false);
  const [label, setLabel] = useState('');
  const [palette, setPalette] = useState(0);

  const toggle = (id: string) => {
    if (value.includes(id)) {
      const next = value.filter((x) => x !== id);
      onChange(next, primary === id ? (next[0] ?? null) : primary);
    } else {
      const next = [...value, id];
      onChange(next, primary ?? id);
    }
  };

  const create = async () => {
    const name = label.trim();
    if (!name) return;
    const existing = all.find((c) => normalizeText(c.label) === normalizeText(name));
    if (existing) {
      if (!value.includes(existing.id)) toggle(existing.id);
      setLabel('');
      setCreating(false);
      return;
    }
    let id = slugify(name) || 'categoria';
    let n = 2;
    while (all.some((c) => c.id === id)) id = `${slugify(name)}-${n++}`;
    const colors = CATEGORY_PALETTE[palette % CATEGORY_PALETTE.length];
    const cat = categorySchema.parse({
      id,
      label: name,
      color: colors.color,
      colorDeep: colors.colorDeep,
      icon: 'Sparkles',
      order: Math.max(0, ...all.map((c) => c.order)) + 1,
      builtIn: false,
    });
    await upsert('categories', cat);
    onChange([...value, id], primary ?? id);
    toast({ kind: 'success', title: `Categoria “${name}” criada` });
    setLabel('');
    setCreating(false);
  };

  return (
    <div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Categorias">
        {categories.map((c) => {
          const on = value.includes(c.id);
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(c.id)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border py-1 pr-3 pl-1 text-[13px] font-semibold transition',
                on ? 'border-transparent text-navy-900 shadow-soft' : 'border-line bg-surface text-ink-soft hover:border-line-strong hover:text-ink',
              )}
              style={on ? { backgroundColor: c.color } : undefined}
            >
              <span className="flex size-6 items-center justify-center rounded-full" style={{ backgroundColor: on ? 'rgba(255,255,255,.55)' : `${c.color}66` }}>
                {on ? <Check className="size-3.5" /> : <CategoryIcon name={c.icon} className="size-3.5" style={{ color: c.colorDeep }} />}
              </span>
              {c.label}
              {on && primary === c.id && value.length > 1 && <span className="ml-0.5 rounded-full bg-white/60 px-1.5 text-[10px] font-bold">principal</span>}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setCreating((v) => !v)}
          className="inline-flex items-center gap-1 rounded-full border border-dashed border-line-strong px-3 py-1 text-[13px] font-semibold text-ink-soft hover:text-ink"
        >
          <Plus className="size-3.5" /> Nova categoria
        </button>
      </div>
      {value.length > 1 && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-ink-faint">Categoria principal:</span>
          <Select value={primary ?? ''} onChange={(e) => onChange(value, e.target.value || null)} className="h-9 w-auto py-0 text-sm" aria-label="Categoria principal">
            {value.map((id) => (
              <option key={id} value={id}>
                {all.find((c) => c.id === id)?.label ?? id}
              </option>
            ))}
          </Select>
        </div>
      )}
      {creating && (
        <div className="mt-3 flex flex-wrap items-end gap-2 rounded-2xl border border-line bg-surface-2/60 p-3">
          <Field label="Nome da categoria" className="min-w-[12rem] flex-1">
            <Input
              value={label}
              autoFocus
              onChange={(e) => setLabel(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void create();
                }
              }}
              placeholder="Ex.: Natação"
            />
          </Field>
          <div className="flex gap-1 pb-1.5" role="radiogroup" aria-label="Cor">
            {CATEGORY_PALETTE.slice(0, 8).map((p, i) => (
              <button
                key={p.color}
                type="button"
                role="radio"
                aria-checked={palette === i}
                aria-label={`Cor ${i + 1}`}
                onClick={() => setPalette(i)}
                className={cn('size-7 rounded-full ring-offset-2 ring-offset-surface-2', palette === i && 'ring-2 ring-ink')}
                style={{ backgroundColor: p.color }}
              />
            ))}
          </div>
          <Button variant="primary" onClick={() => void create()} disabled={!label.trim()}>
            Criar
          </Button>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Pessoas                                                                      */
/* -------------------------------------------------------------------------- */

export async function createPerson(name: string, relation: string, existing: Person[]): Promise<Person> {
  const clean = name.trim();
  let id = slugify(clean) || 'pessoa';
  let n = 2;
  while (existing.some((p) => p.id === id)) id = `${slugify(clean)}-${n++}`;
  const now = nowISO();
  const person = personSchema.parse({ id, name: clean, relation, order: existing.length, createdAt: now, updatedAt: now });
  await useData.getState().upsert('people', person);
  return person;
}

export function PeoplePicker({ people, value, onChange, label = 'Pessoas presentes' }: { people: Person[]; value: string[]; onChange: (ids: string[]) => void; label?: string }) {
  const all = useData((s) => s.people);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [relation, setRelation] = useState('outro');

  const create = async () => {
    if (!name.trim()) return;
    const existing = all.find((p) => !p.deletedAt && normalizeText(p.name) === normalizeText(name));
    const person = existing ?? (await createPerson(name, relation, all));
    if (!value.includes(person.id)) onChange([...value, person.id]);
    if (!existing) toast({ kind: 'success', title: `${person.name} adicionado(a) às pessoas importantes` });
    setName('');
    setCreating(false);
  };

  return (
    <div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
        {people.map((p) => {
          const on = value.includes(p.id);
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? value.filter((x) => x !== p.id) : [...value, p.id])}
              className={cn(
                'inline-flex items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-[13px] font-semibold transition',
                on ? 'border-ink bg-ink text-bg' : 'border-line bg-surface text-ink-soft hover:border-line-strong hover:text-ink',
              )}
            >
              <Avatar person={p} size={24} />
              {p.nickname ?? p.name}
              <span className={cn('text-[11px] font-medium', on ? 'text-bg/70' : 'text-ink-faint')}>{relationLabel(p.relation)}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setCreating((v) => !v)}
          className="inline-flex items-center gap-1 rounded-full border border-dashed border-line-strong px-3 py-1 text-[13px] font-semibold text-ink-soft hover:text-ink"
        >
          <Plus className="size-3.5" /> Nova pessoa
        </button>
      </div>
      {creating && (
        <div className="mt-3 flex flex-wrap items-end gap-2 rounded-2xl border border-line bg-surface-2/60 p-3">
          <Field label="Nome" className="min-w-[10rem] flex-1">
            <Input
              value={name}
              autoFocus
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void create();
                }
              }}
            />
          </Field>
          <Field label="Relação" className="w-44">
            <Select value={relation} onChange={(e) => setRelation(e.target.value)}>
              {RELATION_OPTIONS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </Select>
          </Field>
          <Button variant="primary" onClick={() => void create()} disabled={!name.trim()}>
            Adicionar
          </Button>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Memórias relacionadas                                                        */
/* -------------------------------------------------------------------------- */

export function RelatedPicker({ events, selfId, value, onChange }: { events: MemoryEvent[]; selfId: string; value: string[]; onChange: (ids: string[]) => void }) {
  const [q, setQ] = useState('');
  const byId = useMemo(() => new Map(events.map((e) => [e.id, e])), [events]);
  const results = useMemo(() => {
    if (!q.trim()) return [];
    return events.filter((e) => e.id !== selfId && !value.includes(e.id) && matchesQuery(`${e.title} ${e.shortDescription} ${e.tags.join(' ')}`, q)).slice(0, 8);
  }, [events, q, selfId, value]);
  return (
    <div>
      {value.length > 0 && (
        <ul className="mb-2 space-y-1.5">
          {value.map((id) => {
            const e = byId.get(id);
            return (
              <li key={id} className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate font-semibold text-ink">{e?.title ?? 'Memória removida'}</span>
                {e && <span className="hidden text-xs text-ink-faint sm:inline">{formatEventDate(e, 'short')}</span>}
                <button
                  type="button"
                  aria-label="Remover relação"
                  onClick={() => onChange(value.filter((x) => x !== id))}
                  className="rounded-full p-1 text-ink-faint hover:bg-surface-2 hover:text-ink"
                >
                  <X className="size-3.5" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-faint" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar memória para relacionar…" className="pl-9" aria-label="Buscar memória relacionada" />
      </div>
      {results.length > 0 && (
        <ul className="mt-1.5 overflow-hidden rounded-2xl border border-line bg-surface shadow-soft">
          {results.map((e) => (
            <li key={e.id}>
              <button
                type="button"
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-surface-2"
                onClick={() => {
                  onChange([...value, e.id]);
                  setQ('');
                }}
              >
                <Plus className="size-3.5 text-ink-faint" />
                <span className="min-w-0 flex-1 truncate text-ink">{e.title}</span>
                <span className="text-xs text-ink-faint">{formatEventDate(e, 'short')}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
