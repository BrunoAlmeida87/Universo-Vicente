/**
 * Árvore de conquistas: trilhas formadas pelas relações registradas entre memórias
 * (campo "Memórias relacionadas", inclusive as vindas de um arquivo importado) e
 * pelas ligações criadas aqui pela família. O aplicativo não infere habilidades nem
 * dependências: a lógica das trilhas está em `src/lib/tree.ts`.
 */
import { useMemo, useState } from 'react';
import { hierarchy, tree as d3tree, type HierarchyPointNode } from 'd3';
import { Info, Plus, Search, Sparkles, Trash2, X } from 'lucide-react';
import { Button, Field, Input, Segmented } from '@/components/ui/primitives';
import { Modal } from '@/components/ui/overlay';
import { EmptyState } from '@/components/ui/feedback';
import { CategoryIcon } from '@/components/ui/icons';
import { useActiveEvents, useBirthDate, useCategoryMap, useIsDesktop } from '@/hooks/useAppData';
import { groupByTrack, NO_TRACK, treeLinks, type TreeLink, type TreeLinkOrigin } from '@/lib/tree';
import { useData } from '@/stores/data';
import { toast, useUI } from '@/stores/ui';
import { skillLinkSchema, type MemoryEvent } from '@/domain/schema';
import { eventAgeLabel, formatEventDate, primaryCategoryOf, compareEvents } from '@/domain/events';
import { matchesQuery } from '@/lib/text';
import { newId } from '@/lib/ids';
import { cn } from '@/lib/cn';

interface TNode {
  id: string;
  kind: 'root' | 'track' | 'event';
  label: string;
  event?: MemoryEvent;
  children: TNode[];
}

function trackTree(name: string, links: TreeLink[], events: Map<string, MemoryEvent>): TNode {
  const parentOf = new Map<string, string>();
  const ids = new Set<string>();
  for (const l of links) {
    ids.add(l.fromEventId);
    ids.add(l.toEventId);
    if (!parentOf.has(l.toEventId) && l.toEventId !== l.fromEventId) parentOf.set(l.toEventId, l.fromEventId);
  }
  // Evita ciclos: um nó só pode ter como pai alguém que não seja seu descendente.
  for (const id of ids) {
    const seen = new Set<string>([id]);
    let p = parentOf.get(id);
    while (p) {
      if (seen.has(p)) {
        parentOf.delete(id);
        break;
      }
      seen.add(p);
      p = parentOf.get(p);
    }
  }
  const nodes = new Map<string, TNode>();
  for (const id of ids) nodes.set(id, { id: `${name}:${id}`, kind: 'event', label: events.get(id)!.title, event: events.get(id), children: [] });
  const root: TNode = { id: `track:${name}`, kind: 'track', label: name, children: [] };
  const sorted = [...ids].sort((a, b) => compareEvents(events.get(a)!, events.get(b)!));
  for (const id of sorted) {
    const p = parentOf.get(id);
    (p && nodes.get(p) ? nodes.get(p)!.children : root.children).push(nodes.get(id)!);
  }
  return root;
}

function EventPicker({ events, value, onChange, label }: { events: MemoryEvent[]; value: string | null; onChange: (id: string | null) => void; label: string }) {
  const [q, setQ] = useState('');
  const chosen = value ? events.find((e) => e.id === value) : null;
  const results = q.trim() ? events.filter((e) => matchesQuery(`${e.title} ${e.tags.join(' ')}`, q)).slice(0, 8) : [];
  if (chosen)
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-line bg-surface-2/60 px-3 py-2 text-sm">
        <span className="min-w-0 flex-1 truncate font-semibold text-ink">{chosen.title}</span>
        <span className="text-xs text-ink-faint">{formatEventDate(chosen, 'short')}</span>
        <button type="button" aria-label={`Trocar ${label}`} onClick={() => onChange(null)} className="rounded-full p-1 hover:bg-surface">
          <X className="size-3.5" />
        </button>
      </div>
    );
  return (
    <div>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-faint" />
        <Input aria-label={label} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar memória…" className="pl-9" />
      </div>
      {results.length > 0 && (
        <ul className="mt-1 max-h-56 overflow-auto rounded-2xl border border-line bg-surface shadow-soft">
          {results.map((e) => (
            <li key={e.id}>
              <button type="button" className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-surface-2" onClick={() => onChange(e.id)}>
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

function LinkEditor({ open, onClose, trackNames }: { open: boolean; onClose: () => void; trackNames: string[] }) {
  const events = useActiveEvents();
  const upsert = useData((s) => s.upsert);
  const [track, setTrack] = useState('');
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const save = async () => {
    if (!from || !to || from === to) return;
    const link = skillLinkSchema.parse({ id: newId('lig'), fromEventId: from, toEventId: to, track: track.trim() || null, note });
    await upsert('skillLinks', link);
    toast({ kind: 'success', title: 'Ligação adicionada à árvore' });
    setFrom(null);
    setTo(null);
    setNote('');
    onClose();
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Nova ligação"
      description="Ligue duas memórias que, para a família, fazem parte da mesma trilha (ex.: engatinhar → primeiros passos). Nada é inferido automaticamente."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void save()} disabled={!from || !to || from === to}>
            Salvar ligação
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Trilha" hint="Escolha uma existente ou digite um novo nome.">
          <Input list="tree-tracks" value={track} onChange={(e) => setTrack(e.target.value)} placeholder="Ex.: Locomoção" />
          <datalist id="tree-tracks">
            {trackNames.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </Field>
        <Field label="De (memória anterior)">
          <EventPicker events={events} value={from} onChange={setFrom} label="memória de origem" />
        </Field>
        <Field label="Para (memória seguinte)">
          <EventPicker events={events} value={to} onChange={setTo} label="memória de destino" />
        </Field>
        <Field label="Nota" optional>
          <Input value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

export default function AchievementTree({ events }: { events: MemoryEvent[] }) {
  const links = useData((s) => s.skillLinks);
  const removeHard = useData((s) => s.removeHard);
  const name = useData((s) => s.profile.displayName);
  const birthDate = useBirthDate();
  const cats = useCategoryMap();
  const isDesktop = useIsDesktop();
  const openEvent = useUI((s) => s.openEvent);
  const [editor, setEditor] = useState(false);
  const [manage, setManage] = useState(false);
  const [show, setShow] = useState<'all' | TreeLinkOrigin>('all');

  const byId = useMemo(() => new Map(events.map((e) => [e.id, e])), [events]);
  const allLinks = useMemo(() => treeLinks(events, links, (id) => cats.get(id)?.label ?? null), [events, links, cats]);
  const hasBoth = allLinks.some((l) => l.origin === 'relation') && allLinks.some((l) => l.origin === 'link');
  const tracks = useMemo(() => groupByTrack(show === 'all' ? allLinks : allLinks.filter((l) => l.origin === show)), [allLinks, show]);
  const relationCount = allLinks.filter((l) => l.origin === 'relation').length;
  const trackNames = useMemo(() => Array.from(new Set(links.map((l) => l.track?.trim()).filter(Boolean) as string[])).sort(), [links]);

  const layout = useMemo(() => {
    const root: TNode = { id: 'root', kind: 'root', label: name, children: [...tracks.entries()].map(([t, l]) => trackTree(t, l, byId)) };
    const h = hierarchy(root);
    const leaves = h.leaves().length;
    const dx = 54;
    const dy = 230;
    const t = d3tree<TNode>().nodeSize([dx, dy])(h);
    let x0 = Infinity;
    let x1 = -Infinity;
    t.each((d) => {
      x0 = Math.min(x0, d.x);
      x1 = Math.max(x1, d.x);
    });
    return { root: t, height: x1 - x0 + 80, offset: -x0 + 40, width: (t.height + 1) * dy + 40, leaves };
  }, [tracks, byId, name]);

  const allExtraLinks = useMemo(() => {
    // Ligações que não viraram aresta da árvore (nó com mais de uma origem) — desenhadas tracejadas.
    const edges = new Set<string>();
    layout.root.each((d) => {
      if (d.parent && d.data.event && d.parent.data.event) edges.add(`${d.parent.data.event.id}>${d.data.event.id}`);
    });
    const pos = new Map<string, HierarchyPointNode<TNode>>();
    layout.root.each((d) => d.data.event && !pos.has(`${d.data.id}`) && pos.set(d.data.id, d));
    const out: Array<{ a: HierarchyPointNode<TNode>; b: HierarchyPointNode<TNode> }> = [];
    for (const [t, ls] of tracks) {
      for (const l of ls) {
        if (edges.has(`${l.fromEventId}>${l.toEventId}`)) continue;
        const a = pos.get(`${t}:${l.fromEventId}`);
        const b = pos.get(`${t}:${l.toEventId}`);
        if (a && b) out.push({ a, b });
      }
    }
    return out;
  }, [layout, tracks]);

  if (!tracks.size) {
    return (
      <div className="px-4 sm:px-6 lg:px-10">
        <EmptyState
          kind="planet"
          title="A árvore ainda não tem galhos"
          description="Os galhos aparecem quando memórias estão relacionadas (campo “Memórias relacionadas” de cada memória, ou relações vindas de um arquivo importado), ou quando vocês ligam memórias que contam uma mesma trilha — por exemplo, “sentou sozinho” → “engatinhou” → “primeiros passos”."
          action={
            <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditor(true)}>
              Criar a primeira ligação
            </Button>
          }
        />
        <LinkEditor open={editor} onClose={() => setEditor(false)} trackNames={trackNames} />
      </div>
    );
  }

  const nodeCard = (e: MemoryEvent, compact = false) => {
    const cat = primaryCategoryOf(e, cats);
    return (
      <button
        type="button"
        onClick={() => openEvent(e.id)}
        title={e.title}
        className={cn(
          'flex w-full items-center gap-2 rounded-2xl border bg-surface text-left shadow-soft transition hover:-translate-y-0.5 hover:shadow-lift',
          e.isFirstTime ? 'border-honey/80' : 'border-line',
          compact ? 'p-1.5 pr-3' : 'p-2 pr-3',
        )}
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: `${cat.color}77` }}>
          {e.isFirstTime ? <Sparkles className="size-4 text-navy-900" /> : <CategoryIcon name={cat.icon} className="size-4" style={{ color: cat.colorDeep }} />}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[13px] font-semibold text-ink">{e.title}</span>
          <span className="block truncate text-[11px] text-ink-faint">{birthDate ? eventAgeLabel(e, birthDate) : formatEventDate(e, 'short')}</span>
        </span>
      </button>
    );
  };

  return (
    <div className="px-4 sm:px-6 lg:px-10">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <p className="flex min-w-0 flex-1 basis-80 items-start gap-2 text-sm text-ink-soft">
          <Info className="mt-0.5 size-4 shrink-0 text-ink-faint" />
          <span>
            Os galhos ligam memórias que foram registradas como relacionadas, da mais antiga para a mais recente, agrupadas pela área que têm em comum — e as ligações criadas aqui.
            A árvore organiza lembranças: não indica pré-requisitos, atrasos ou dependências clínicas.
          </span>
        </p>
        {hasBoth && (
          <Segmented<'all' | TreeLinkOrigin>
            size="sm"
            ariaLabel="Origem dos galhos"
            value={show}
            onChange={setShow}
            options={[
              { value: 'all', label: 'Tudo' },
              { value: 'relation', label: 'Relações entre memórias' },
              { value: 'link', label: 'Ligações criadas aqui' },
            ]}
          />
        )}
        <Button variant="ghost" onClick={() => setManage((v) => !v)}>
          {manage ? 'Fechar gerenciamento' : 'Gerenciar ligações'}
        </Button>
        <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditor(true)}>
          Nova ligação
        </Button>
      </div>

      {isDesktop ? (
        <div className="overflow-auto rounded-[28px] border border-line bg-surface shadow-soft scrollbar-soft">
          <div className="relative" style={{ width: layout.width + 200, height: layout.height }}>
            <svg className="absolute inset-0" width={layout.width + 200} height={layout.height} aria-hidden>
              {layout.root.links().map((l) => {
                const sx = l.source.y + (l.source.data.kind === 'root' ? 120 : l.source.data.kind === 'track' ? 150 : 200);
                const sy = l.source.x + layout.offset;
                const tx = l.target.y + 20;
                const ty = l.target.x + layout.offset;
                const mx = (sx + tx) / 2;
                return (
                  <path
                    key={`${l.source.data.id}-${l.target.data.id}`}
                    d={`M${sx},${sy} C${mx},${sy} ${mx},${ty} ${tx},${ty}`}
                    fill="none"
                    className={l.source.data.kind === 'root' ? 'stroke-line-strong' : 'stroke-lilac-deep/50'}
                    strokeWidth={l.source.data.kind === 'event' ? 2 : 1.5}
                  />
                );
              })}
              {allExtraLinks.map(({ a, b }) => (
                <path
                  key={`x-${a.data.id}-${b.data.id}`}
                  d={`M${a.y + 200},${a.x + layout.offset} C${a.y + 230},${a.x + layout.offset} ${b.y - 10},${b.x + layout.offset} ${b.y + 20},${b.x + layout.offset}`}
                  fill="none"
                  strokeDasharray="4 4"
                  className="stroke-terracotta/70"
                  strokeWidth={1.5}
                />
              ))}
            </svg>
            {layout.root.descendants().map((d) => (
              <div key={d.data.id} className="absolute -translate-y-1/2" style={{ left: d.y + 20, top: d.x + layout.offset, width: d.data.kind === 'event' ? 190 : undefined }}>
                {d.data.kind === 'root' && <span className="inline-flex items-center rounded-full bg-ink px-4 py-2 font-display text-lg text-bg shadow-lift">{d.data.label}</span>}
                {d.data.kind === 'track' && (
                  // Fundo opaco por baixo da cor translúcida: a linha que chega na trilha não risca o nome.
                  <span className="inline-flex rounded-full bg-surface">
                    <span className="inline-flex items-center rounded-full border border-lilac-deep/40 bg-lilac/30 px-3.5 py-1.5 text-sm font-bold whitespace-nowrap text-ink">
                      {d.data.label}
                    </span>
                  </span>
                )}
                {d.data.kind === 'event' && d.data.event && nodeCard(d.data.event, true)}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {[...tracks.entries()].map(([t, ls]) => {
            const ids = Array.from(new Set(ls.flatMap((l) => [l.fromEventId, l.toEventId])))
              .map((id) => byId.get(id)!)
              .sort(compareEvents);
            return (
              <div key={t} className="rounded-[24px] border border-line bg-surface p-4 shadow-soft">
                <p className="mb-3 inline-flex rounded-full bg-lilac/30 px-3 py-1 text-sm font-bold text-ink">{t}</p>
                <ol className="relative space-y-2 pl-5">
                  <span className="absolute top-2 bottom-2 left-[7px] w-0.5 rounded-full bg-lilac/60" aria-hidden />
                  {ids.map((e) => (
                    <li key={e.id} className="relative">
                      <span className="absolute top-1/2 -left-[17px] size-2.5 -translate-y-1/2 rounded-full bg-lilac-deep ring-2 ring-surface" aria-hidden />
                      {nodeCard(e)}
                    </li>
                  ))}
                </ol>
              </div>
            );
          })}
        </div>
      )}

      {manage && (
        <div className="mt-5 rounded-[24px] border border-line bg-surface p-5 shadow-soft">
          <p className="mb-1 font-display text-xl text-ink">Ligações criadas aqui ({links.length})</p>
          {relationCount > 0 && (
            <p className="mb-3 text-xs text-ink-faint">
              {relationCount === 1 ? 'A relação entre memórias' : `As ${relationCount} relações entre memórias`} também {relationCount === 1 ? 'forma' : 'formam'} galhos e{' '}
              {relationCount === 1 ? 'é editada' : 'são editadas'} no formulário de cada memória, em “Memórias relacionadas”.
            </p>
          )}
          {links.length === 0 && <p className="text-sm text-ink-soft">Nenhuma ligação criada aqui ainda.</p>}
          <ul className="divide-y divide-line">
            {links.map((l) => {
              const a = byId.get(l.fromEventId);
              const b = byId.get(l.toEventId);
              return (
                <li key={l.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                  <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs font-semibold text-ink-soft">{l.track || NO_TRACK}</span>
                  <span className="min-w-0 flex-1 truncate text-ink">
                    {a?.title ?? 'memória fora do filtro'} → {b?.title ?? 'memória fora do filtro'}
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<Trash2 className="size-3.5" />}
                    onClick={() => {
                      void removeHard('skillLinks', l.id);
                      toast({ kind: 'info', title: 'Ligação removida', action: { label: 'Desfazer', onClick: () => void useData.getState().upsert('skillLinks', l) } });
                    }}
                  >
                    Remover
                  </Button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <LinkEditor open={editor} onClose={() => setEditor(false)} trackNames={trackNames} />
    </div>
  );
}
