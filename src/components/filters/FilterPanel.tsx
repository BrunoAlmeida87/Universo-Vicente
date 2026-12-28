import { useMemo, useState, type ReactNode } from 'react';
import { Bookmark, BookmarkPlus, ChevronDown, RotateCcw, Trash2, X } from 'lucide-react';
import { useFilters } from '@/stores/filters';
import { useData } from '@/stores/data';
import { useActiveEvents, useActivePeople, useCategories, useFacets, useFilteredEvents, useBirthDate } from '@/hooks/useAppData';
import { coerceFilter, countActiveFilters, filterChips, toggleValue, type FacetOption, type GroupMode, type TriUnset } from '@/lib/filters';
import { Button, Chip, IconButton, Input, Segmented } from '@/components/ui/primitives';
import { cn } from '@/lib/cn';
import { newId, nowISO } from '@/lib/ids';
import { normalizeText } from '@/lib/text';
import { toast, useUI } from '@/stores/ui';

function Section({ title, children, defaultOpen = true, aside }: { title: string; children: ReactNode; defaultOpen?: boolean; aside?: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="border-b border-line/70 py-3.5">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="flex flex-1 items-center gap-2 text-left text-[12px] font-bold tracking-[0.12em] text-ink-faint uppercase"
          aria-expanded={open}
        >
          <ChevronDown className={cn('size-3.5 transition-transform', !open && '-rotate-90')} />
          {title}
        </button>
        {aside}
      </div>
      {open && <div className="mt-3">{children}</div>}
    </section>
  );
}

function ModeToggle({ value, onChange }: { value: GroupMode; onChange: (v: GroupMode) => void }) {
  return (
    <Segmented
      size="sm"
      value={value}
      onChange={onChange}
      ariaLabel="Modo de combinação"
      options={[
        { value: 'or', label: 'OU' },
        { value: 'and', label: 'E' },
      ]}
    />
  );
}

function ChipGroup<V extends string | number>({ options, selected, onToggle, limit = 40 }: { options: FacetOption<V>[]; selected: V[]; onToggle: (v: V) => void; limit?: number }) {
  const [all, setAll] = useState(false);
  const visible = all ? options : options.slice(0, limit);
  if (!options.length) return <p className="text-xs text-ink-faint">Nenhuma opção nos registros.</p>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {visible.map((o) => (
        <Chip key={String(o.value)} active={selected.includes(o.value)} onClick={() => onToggle(o.value)} color={o.color} count={o.count}>
          {o.label}
        </Chip>
      ))}
      {options.length > limit && (
        <button type="button" className="px-2 text-xs font-semibold text-ink-soft underline" onClick={() => setAll(!all)}>
          {all ? 'mostrar menos' : `+${options.length - limit}`}
        </button>
      )}
    </div>
  );
}

function TriRow<V extends TriUnset>({ label, value, counts, onChange }: { label: string; value: V; counts: { yes: number; no: number; unset: number }; onChange: (v: V) => void }) {
  // "Não informado" só aparece quando existe (ex.: registros importados sem essa informação).
  const showUnset = counts.unset > 0 || value === 'unset';
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-1">
      <span className="text-[13.5px] font-medium text-ink">{label}</span>
      <Segmented
        size="sm"
        value={value}
        onChange={onChange}
        ariaLabel={label}
        options={[
          { value: 'any' as V, label: 'Todos' },
          { value: 'yes' as V, label: `Sim · ${counts.yes}` },
          { value: 'no' as V, label: `Não · ${counts.no}` },
          ...(showUnset ? [{ value: 'unset' as V, label: `Não informado · ${counts.unset}` }] : []),
        ]}
      />
    </div>
  );
}

export function FilterPanel({ onClose, embedded }: { onClose?: () => void; embedded?: boolean }) {
  const filter = useFilters((s) => s.filter);
  const patch = useFilters((s) => s.patch);
  const setFilter = useFilters((s) => s.setFilter);
  const clear = useFilters((s) => s.clear);
  const facets = useFacets();
  const filtered = useFilteredEvents();
  const all = useActiveEvents();
  const categories = useCategories(true);
  const people = useActivePeople();
  const birthDate = useBirthDate();
  const savedFilters = useData((s) => s.savedFilters);
  const upsert = useData((s) => s.upsert);
  const removeHard = useData((s) => s.removeHard);
  const [tagQuery, setTagQuery] = useState('');
  const [saveName, setSaveName] = useState('');
  const active = countActiveFilters(filter);
  const chips = useMemo(() => filterChips(filter, { categories, people }), [filter, categories, people]);

  const tagOptions = useMemo(() => {
    const q = normalizeText(tagQuery);
    return q ? facets.tags.filter((t) => normalizeText(t.label).includes(q)) : facets.tags;
  }, [facets.tags, tagQuery]);

  const saveCurrent = async () => {
    const name = saveName.trim() || `Filtro ${savedFilters.length + 1}`;
    await upsert('savedFilters', { id: newId('filtro'), name, filter: filter as unknown as Record<string, unknown>, createdAt: nowISO() });
    setSaveName('');
    toast({ kind: 'success', title: 'Filtro salvo', description: name });
  };

  return (
    <div className={cn('flex h-full flex-col', embedded && 'h-auto')}>
      {!embedded && (
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <div>
            <p className="font-display text-lg text-ink">Filtros</p>
            <p className="text-xs text-ink-faint" aria-live="polite">
              {filtered.length.toLocaleString('pt-BR')} de {all.length.toLocaleString('pt-BR')} memórias
            </p>
          </div>
          {onClose && (
            <IconButton label="Fechar filtros" onClick={onClose} size="sm">
              <X className="size-4" />
            </IconButton>
          )}
        </div>
      )}
      {embedded && (
        <p className="pb-2 text-xs text-ink-faint" aria-live="polite">
          {filtered.length.toLocaleString('pt-BR')} de {all.length.toLocaleString('pt-BR')} memórias
        </p>
      )}
      <div className={cn('min-h-0 flex-1 overflow-y-auto scrollbar-soft', !embedded && 'px-5')}>
        {chips.length > 0 && (
          <div className="flex flex-wrap gap-1.5 border-b border-line/70 py-3">
            {chips.map((c) => (
              <Chip key={c.id} onRemove={() => setFilter(c.remove(filter))}>
                {c.label}
              </Chip>
            ))}
          </div>
        )}

        <Section title="Busca e combinação">
          <Input value={filter.text} onChange={(e) => patch({ text: e.target.value })} placeholder="Texto livre (ignora acentos)" aria-label="Texto livre" />
          <div className="mt-3 flex items-center justify-between gap-2">
            <span className="text-[13px] text-ink-soft">Entre grupos de filtros</span>
            <Segmented
              size="sm"
              value={filter.combinator}
              onChange={(v) => patch({ combinator: v })}
              ariaLabel="Combinador entre grupos"
              options={[
                { value: 'and', label: 'Todos (E)' },
                { value: 'or', label: 'Qualquer (OU)' },
              ]}
            />
          </div>
        </Section>

        <Section title="Filtros salvos" defaultOpen={savedFilters.length > 0}>
          <div className="space-y-1.5">
            {savedFilters.map((s) => (
              <div key={s.id} className="flex items-center gap-1.5">
                <button
                  type="button"
                  className="flex min-w-0 flex-1 items-center gap-2 rounded-xl px-2 py-1.5 text-left text-sm font-medium text-ink hover:bg-surface-2"
                  onClick={() => setFilter(coerceFilter(s.filter))}
                >
                  <Bookmark className="size-3.5 shrink-0 text-gold" />
                  <span className="truncate">{s.name}</span>
                </button>
                <IconButton label={`Excluir filtro ${s.name}`} size="sm" onClick={() => void removeHard('savedFilters', s.id)}>
                  <Trash2 className="size-3.5" />
                </IconButton>
              </div>
            ))}
            <div className="flex gap-1.5 pt-1">
              <Input className="h-9 text-sm" value={saveName} onChange={(e) => setSaveName(e.target.value)} placeholder="Nome do filtro" aria-label="Nome do filtro a salvar" />
              <Button size="sm" className="h-9" icon={<BookmarkPlus className="size-3.5" />} disabled={!active} onClick={() => void saveCurrent()}>
                Salvar
              </Button>
            </div>
          </div>
        </Section>

        <Section title="Período">
          <p className="mb-1.5 text-xs font-semibold text-ink-soft">Ano</p>
          <ChipGroup options={facets.years} selected={filter.years} onToggle={(v) => patch({ years: toggleValue(filter.years, v) })} />
          <p className="mt-3 mb-1.5 text-xs font-semibold text-ink-soft">Mês</p>
          <ChipGroup options={facets.months} selected={filter.months} onToggle={(v) => patch({ months: toggleValue(filter.months, v) })} />
          <details className="mt-3">
            <summary className="cursor-pointer text-xs font-semibold text-ink-soft">Dia do mês</summary>
            <div className="mt-2 grid grid-cols-8 gap-1">
              {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={filter.days.includes(d)}
                  onClick={() => patch({ days: toggleValue(filter.days, d) })}
                  className={cn('h-8 rounded-lg text-xs font-semibold', filter.days.includes(d) ? 'bg-ink text-bg' : 'bg-surface-2 text-ink-soft hover:bg-surface-3')}
                >
                  {d}
                </button>
              ))}
            </div>
          </details>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <label className="text-xs font-semibold text-ink-soft">
              De
              <Input type="date" className="mt-1 h-9 text-sm" value={filter.dateFrom ?? ''} onChange={(e) => patch({ dateFrom: e.target.value || null })} />
            </label>
            <label className="text-xs font-semibold text-ink-soft">
              Até
              <Input type="date" className="mt-1 h-9 text-sm" value={filter.dateTo ?? ''} onChange={(e) => patch({ dateTo: e.target.value || null })} />
            </label>
          </div>
        </Section>

        <Section title="Idade" defaultOpen={!!birthDate}>
          {!birthDate ? (
            <p className="text-xs text-ink-faint">Informe a data de nascimento no perfil para filtrar por idade.</p>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs font-semibold text-ink-soft">
                  De (meses)
                  <Input
                    type="number"
                    min={0}
                    max={240}
                    className="mt-1 h-9 text-sm"
                    value={filter.ageMonthsFrom ?? ''}
                    onChange={(e) => patch({ ageMonthsFrom: e.target.value === '' ? null : Number(e.target.value) })}
                  />
                </label>
                <label className="text-xs font-semibold text-ink-soft">
                  Até (meses)
                  <Input
                    type="number"
                    min={0}
                    max={240}
                    className="mt-1 h-9 text-sm"
                    value={filter.ageMonthsTo ?? ''}
                    onChange={(e) => patch({ ageMonthsTo: e.target.value === '' ? null : Number(e.target.value) })}
                  />
                </label>
              </div>
              <p className="mt-3 mb-1.5 text-xs font-semibold text-ink-soft">Idade em anos</p>
              <ChipGroup options={facets.ageYears} selected={filter.ageYears} onToggle={(v) => patch({ ageYears: toggleValue(filter.ageYears, v) })} />
            </>
          )}
        </Section>

        <Section title="Categorias" aside={<ModeToggle value={filter.categoriesMode} onChange={(v) => patch({ categoriesMode: v })} />}>
          <ChipGroup options={facets.categories} selected={filter.categories} onToggle={(v) => patch({ categories: toggleValue(filter.categories, v) })} />
          {facets.subcategories.length > 0 && (
            <>
              <p className="mt-3 mb-1.5 text-xs font-semibold text-ink-soft">Subcategorias</p>
              <ChipGroup
                options={facets.subcategories}
                selected={filter.subcategories}
                onToggle={(v) => patch({ subcategories: toggleValue(filter.subcategories, v) })}
                limit={16}
              />
            </>
          )}
        </Section>

        <Section title="Pessoas presentes" aside={<ModeToggle value={filter.peopleMode} onChange={(v) => patch({ peopleMode: v })} />}>
          <ChipGroup options={facets.people} selected={filter.people} onToggle={(v) => patch({ people: toggleValue(filter.people, v) })} />
        </Section>

        <Section title="Locais" defaultOpen={false}>
          <ChipGroup options={facets.locations} selected={filter.locations} onToggle={(v) => patch({ locations: toggleValue(filter.locations, v) })} limit={20} />
        </Section>

        <Section title="Importância e marcadores">
          <ChipGroup options={facets.importance} selected={filter.importance} onToggle={(v) => patch({ importance: toggleValue(filter.importance, v) })} />
          <div className="mt-3 space-y-1">
            <TriRow label="Primeira vez" value={filter.firstTime} counts={facets.flags.firstTime} onChange={(v) => patch({ firstTime: v })} />
            <TriRow label="Favorito" value={filter.favorite} counts={facets.flags.favorite} onChange={(v) => patch({ favorite: v })} />
            <TriRow label="Fotografia" value={filter.hasPhoto} counts={facets.flags.hasPhoto} onChange={(v) => patch({ hasPhoto: v })} />
            <TriRow label="Vídeo" value={filter.hasVideo} counts={facets.flags.hasVideo} onChange={(v) => patch({ hasVideo: v })} />
            <TriRow label="Áudio" value={filter.hasAudio} counts={facets.flags.hasAudio} onChange={(v) => patch({ hasAudio: v })} />
          </div>
        </Section>

        <Section title="Tags" defaultOpen={false} aside={<ModeToggle value={filter.tagsMode} onChange={(v) => patch({ tagsMode: v })} />}>
          <Input className="mb-2 h-9 text-sm" value={tagQuery} onChange={(e) => setTagQuery(e.target.value)} placeholder="Procurar tag" aria-label="Procurar tag" />
          <ChipGroup options={tagOptions} selected={filter.tags.map(normalizeText)} onToggle={(v) => patch({ tags: toggleValue(filter.tags.map(normalizeText), v) })} limit={24} />
        </Section>

        <Section title="Origem e precisão" defaultOpen={false}>
          <p className="mb-1.5 text-xs font-semibold text-ink-soft">Natureza do registro</p>
          <ChipGroup
            options={facets.sourceTypes.filter((o) => o.count > 0 || filter.sourceTypes.includes(o.value as never))}
            selected={filter.sourceTypes as string[]}
            onToggle={(v) => patch({ sourceTypes: toggleValue(filter.sourceTypes as string[], v) as typeof filter.sourceTypes })}
          />
          <p className="mt-3 mb-1.5 text-xs font-semibold text-ink-soft">Origem informada</p>
          <ChipGroup options={facets.sources} selected={filter.sources} onToggle={(v) => patch({ sources: toggleValue(filter.sources, v) })} limit={12} />
          <p className="mt-3 mb-1.5 text-xs font-semibold text-ink-soft">Grau de precisão da data</p>
          <ChipGroup
            options={facets.precisions}
            selected={filter.precisions as string[]}
            onToggle={(v) => patch({ precisions: toggleValue(filter.precisions as string[], v) as typeof filter.precisions })}
          />
        </Section>
      </div>
      <div className={cn('flex items-center justify-between gap-2 border-t border-line py-3', !embedded && 'px-5')}>
        <span className="text-xs text-ink-faint">{active ? `${active} filtro${active > 1 ? 's' : ''} ativo${active > 1 ? 's' : ''}` : 'Sem filtros'}</span>
        <Button size="sm" variant="ghost" icon={<RotateCcw className="size-3.5" />} onClick={clear} disabled={!active}>
          Limpar filtros
        </Button>
      </div>
    </div>
  );
}

/** Barra compacta de filtros ativos para o topo das visualizações. */
export function ActiveFilterBar({ className }: { className?: string }) {
  const filter = useFilters((s) => s.filter);
  const setFilter = useFilters((s) => s.setFilter);
  const clear = useFilters((s) => s.clear);
  const setPanel = useUI((s) => s.setFilterPanelOpen);
  const categories = useCategories(true);
  const people = useActivePeople();
  const chips = useMemo(() => filterChips(filter, { categories, people }), [filter, categories, people]);
  const filtered = useFilteredEvents();
  if (!chips.length) return null;
  return (
    <div className={cn('flex flex-wrap items-center gap-1.5', className)} data-no-print>
      <span className="mr-1 text-xs font-semibold text-ink-faint">
        {filtered.length} resultado{filtered.length === 1 ? '' : 's'} ·
      </span>
      {chips.map((c) => (
        <Chip key={c.id} onRemove={() => setFilter(c.remove(filter))}>
          {c.label}
        </Chip>
      ))}
      <button type="button" className="text-xs font-semibold text-ink-soft underline underline-offset-2" onClick={clear}>
        limpar
      </button>
      <button type="button" className="text-xs font-semibold text-ink-soft underline underline-offset-2" onClick={() => setPanel(true)}>
        editar
      </button>
    </div>
  );
}
