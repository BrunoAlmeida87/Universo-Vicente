import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { CakeSlice, Plus, Search, Sparkles } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, Card, Input, Segmented } from '@/components/ui/primitives';
import { EmptyState } from '@/components/ui/feedback';
import { Avatar } from '@/components/media/Media';
import { PersonForm } from '@/features/people/PersonForm';
import { birthdayText } from '@/features/people/birthday';
import { useActiveEvents, useActivePeople, useToday } from '@/hooks/useAppData';
import { relationLabel } from '@/domain/labels';
import { formatShortDate } from '@/lib/dates';
import { normalizeText, pluralize } from '@/lib/text';

type Sort = 'memorias' | 'nome' | 'aniversario';

export default function PeoplePage() {
  const people = useActivePeople();
  const events = useActiveEvents();
  const today = useToday();
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('memorias');
  const [formOpen, setFormOpen] = useState(false);

  const stats = useMemo(() => {
    const map = new Map<string, { count: number; firsts: number; last: string | null }>();
    for (const e of events)
      for (const id of e.people) {
        const s = map.get(id) ?? { count: 0, firsts: 0, last: null };
        s.count++;
        if (e.isFirstTime) s.firsts++;
        if (e.date && (!s.last || e.date > s.last)) s.last = e.date;
        map.set(id, s);
      }
    return map;
  }, [events]);

  const list = useMemo(() => {
    const q = normalizeText(query);
    const filtered = people.filter((p) => !q || normalizeText(`${p.name} ${p.nickname ?? ''} ${relationLabel(p.relation)}`).includes(q));
    return filtered.sort((a, b) => {
      if (sort === 'nome') return a.name.localeCompare(b.name, 'pt-BR');
      if (sort === 'aniversario') return (birthdayText(a, today)?.days ?? 9999) - (birthdayText(b, today)?.days ?? 9999);
      return (stats.get(b.id)?.count ?? 0) - (stats.get(a.id)?.count ?? 0) || a.order - b.order;
    });
  }, [people, query, sort, stats, today]);

  const upcoming = people
    .map((p) => ({ p, b: birthdayText(p, today) }))
    .filter((x) => x.b && x.b.days <= 30)
    .sort((a, b) => a.b!.days - b.b!.days);

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Vicente"
        title="Pessoas importantes"
        description="Quem faz parte das memórias. Cada pessoa tem a própria linha do tempo com Vicente."
        actions={
          <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setFormOpen(true)}>
            Nova pessoa
          </Button>
        }
      />
      <div className="space-y-5 px-4 sm:px-6 lg:px-10">
        {upcoming.length > 0 && (
          <Card className="flex flex-wrap items-center gap-x-5 gap-y-2 p-4">
            <span className="flex items-center gap-2 text-sm font-semibold text-ink">
              <CakeSlice className="size-4 text-gold-ink" /> Aniversários nos próximos 30 dias
            </span>
            {upcoming.map(({ p, b }) => (
              <Link
                key={p.id}
                to={`/pessoas/${p.id}`}
                className="flex items-center gap-2 rounded-full py-0.5 pr-3 pl-0.5 text-[13px] text-ink-soft hover:bg-surface-2 hover:text-ink"
              >
                <Avatar person={p} size={26} />
                <span>
                  <strong className="font-semibold text-ink">{p.nickname ?? p.name}</strong> · {b!.label}
                </span>
              </Link>
            ))}
          </Card>
        )}
        {people.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-faint" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar pessoa ou relação" className="pl-9" aria-label="Buscar pessoa" />
            </div>
            <Segmented<Sort>
              ariaLabel="Ordenar por"
              value={sort}
              onChange={setSort}
              options={[
                { value: 'memorias', label: 'Mais memórias' },
                { value: 'nome', label: 'Nome' },
                { value: 'aniversario', label: 'Aniversário' },
              ]}
            />
          </div>
        )}
        {!people.length ? (
          <EmptyState
            kind="planet"
            title="Nenhuma pessoa cadastrada"
            description="Cadastre a família, amigos e cuidadores para marcar quem estava presente em cada memória."
            action={
              <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setFormOpen(true)}>
                Nova pessoa
              </Button>
            }
          />
        ) : !list.length ? (
          <EmptyState kind="telescope" title="Ninguém com esse nome" description="Tente outra busca." />
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {list.map((p) => {
              const s = stats.get(p.id);
              const b = birthdayText(p, today);
              return (
                <li key={p.id}>
                  <Link
                    to={`/pessoas/${p.id}`}
                    className="group flex h-full items-start gap-4 rounded-card border border-line bg-surface p-4 shadow-soft transition hover:-translate-y-0.5 hover:shadow-lift"
                  >
                    <Avatar person={p} size={56} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-display text-xl text-ink group-hover:underline">{p.name}</span>
                      <span className="block truncate text-[13px] text-ink-faint">
                        {relationLabel(p.relation)}
                        {p.nickname && p.nickname !== p.name ? ` · “${p.nickname}”` : ''}
                      </span>
                      <span className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[12.5px] text-ink-soft">
                        <span>{pluralize(s?.count ?? 0, 'memória', 'memórias')}</span>
                        {s?.firsts ? (
                          <span className="inline-flex items-center gap-1">
                            <Sparkles className="size-3.5 text-gold-ink" aria-hidden /> {pluralize(s.firsts, 'primeira vez', 'primeiras vezes')}
                          </span>
                        ) : null}
                      </span>
                      <span className="mt-1 block text-[12px] text-ink-faint">
                        {s?.last ? `Última memória em ${formatShortDate(s.last)}` : 'Ainda sem memórias marcadas'}
                        {b && b.days <= 30 ? ` · aniversário ${b.days === 0 ? 'hoje' : `em ${b.days} dias`}` : ''}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <PersonForm open={formOpen} onClose={() => setFormOpen(false)} />
    </div>
  );
}
