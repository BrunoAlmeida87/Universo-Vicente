import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ArrowLeft, CakeSlice, ListFilter, Mail, MessageCircle, Pencil, Quote, Trash2, Undo2 } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, Card } from '@/components/ui/primitives';
import { EmptyState } from '@/components/ui/feedback';
import { Avatar } from '@/components/media/Media';
import { CategoryBadge } from '@/components/events/EventCard';
import { PersonForm } from '@/features/people/PersonForm';
import { useActiveEvents, useBirthDate, useCategoryMap, useToday } from '@/hooks/useAppData';
import { useData } from '@/stores/data';
import { useFilters } from '@/stores/filters';
import { confirmDialog, toast, useUI } from '@/stores/ui';
import { relationLabel } from '@/domain/labels';
import { primaryCategoryOf, sortEvents } from '@/domain/events';
import { formatAgeShort, safeAgeAt } from '@/lib/age';
import { formatShortDate } from '@/lib/dates';
import { wordDate } from '@/lib/words';
import { pluralize, quoted } from '@/lib/text';
import { emptyFilter } from '@/lib/filters';
import { birthdayText } from '@/features/people/birthday';
import VerticalTimeline from '@/features/timeline/VerticalTimeline';

export default function PersonPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const people = useData((s) => s.people);
  const words = useData((s) => s.words);
  const stories = useData((s) => s.stories);
  const letters = useData((s) => s.letters);
  const softDelete = useData((s) => s.softDelete);
  const restore = useData((s) => s.restore);
  const events = useActiveEvents();
  const cats = useCategoryMap();
  const birthDate = useBirthDate();
  const today = useToday();
  const setFilter = useFilters((s) => s.setFilter);
  const openEvent = useUI((s) => s.openEvent);
  const [editing, setEditing] = useState(false);
  const person = people.find((p) => p.id === id) ?? null;

  const mine = useMemo(() => events.filter((e) => e.people.includes(id)), [events, id]);
  const dated = useMemo(() => sortEvents(mine.filter((e) => e.date)), [mine]);
  const firstEv = dated[0] ?? null;
  const lastEv = dated[dated.length - 1] ?? null;
  const topCats = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of mine) {
      const c = primaryCategoryOf(e, cats);
      m.set(c.id, (m.get(c.id) ?? 0) + 1);
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
  }, [mine, cats]);
  const saidTo = words.filter((w) => !w.deletedAt && w.saidTo.includes(id));
  const withStories = stories.filter((s) => !s.deletedAt && s.people.includes(id));
  const authored = letters.filter((l) => !l.deletedAt && l.authorPersonId === id);

  if (!person) {
    return (
      <div className="px-4 py-16 sm:px-6 lg:px-10">
        <EmptyState
          kind="telescope"
          title="Pessoa não encontrada"
          description="Ela pode ter sido removida ou o endereço está incorreto."
          action={
            <Button onClick={() => navigate('/pessoas')} icon={<ArrowLeft className="size-4" />}>
              Voltar para pessoas
            </Button>
          }
        />
      </div>
    );
  }

  if (person.deletedAt) {
    return (
      <div className="px-4 py-16 sm:px-6 lg:px-10">
        <EmptyState
          kind="telescope"
          title={`${person.name} está na lixeira`}
          description="As memórias continuam guardadas. Restaure para voltar a ver a linha do tempo."
          action={
            <Button variant="primary" icon={<Undo2 className="size-4" />} onClick={() => void restore('people', person.id)}>
              Restaurar
            </Button>
          }
        />
      </div>
    );
  }

  const b = birthdayText(person, today);
  const firstAge = firstEv ? safeAgeAt(birthDate, firstEv.date) : null;
  const remove = async () => {
    const ok = await confirmDialog({
      title: `Excluir ${person.name}?`,
      description: `A pessoa vai para a lixeira (Backup e dados). ${mine.length ? `As ${mine.length} memórias continuam guardadas, só perdem o nome até a restauração.` : ''}`,
      confirmLabel: 'Excluir',
      tone: 'danger',
    });
    if (!ok) return;
    await softDelete('people', person.id);
    navigate('/pessoas');
    toast({ kind: 'success', title: `${person.name} excluído(a)`, action: { label: 'Desfazer', onClick: () => void restore('people', person.id) } });
  };
  const seeInTimeline = () => {
    setFilter({ ...emptyFilter(), people: [person.id] });
    navigate('/explorar/vertical');
  };

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow={
          <Link to="/pessoas" className="inline-flex items-center gap-1 hover:text-ink">
            <ArrowLeft className="size-3.5" /> Pessoas importantes
          </Link>
        }
        title={person.name}
        description={`${relationLabel(person.relation)}${person.nickname && person.nickname !== person.name ? ` · Vicente chama de “${person.nickname}”` : ''}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button icon={<ListFilter className="size-4" />} onClick={seeInTimeline} disabled={!mine.length}>
              Filtrar memórias
            </Button>
            <Button icon={<Pencil className="size-4" />} onClick={() => setEditing(true)}>
              Editar
            </Button>
            <Button variant="ghost" icon={<Trash2 className="size-4" />} onClick={() => void remove()} aria-label={`Excluir ${person.name}`} />
          </div>
        }
      />
      <div className="space-y-5 px-4 sm:px-6 lg:px-10">
        <Card className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center">
          <Avatar person={person} size={88} className="ring-4" />
          <dl className="grid flex-1 grid-cols-2 gap-3 lg:grid-cols-4">
            <div>
              <dt className="text-[11.5px] font-semibold text-ink-faint">Memórias juntos</dt>
              <dd className="text-2xl font-semibold text-ink">{mine.length.toLocaleString('pt-BR')}</dd>
            </div>
            <div>
              <dt className="text-[11.5px] font-semibold text-ink-faint">Primeiras vezes juntos</dt>
              <dd className="text-2xl font-semibold text-ink">{mine.filter((e) => e.isFirstTime).length.toLocaleString('pt-BR')}</dd>
            </div>
            <div>
              <dt className="text-[11.5px] font-semibold text-ink-faint">Primeira memória</dt>
              <dd className="text-[15px] font-semibold text-ink">
                {firstEv ? (
                  <button type="button" className="text-left hover:underline" onClick={() => openEvent(firstEv.id)}>
                    {formatShortDate(firstEv.date!)}
                    {firstAge && !firstAge.beforeBirth ? (
                      <span className="block text-xs font-normal text-ink-faint">
                        {formatAgeShort(firstAge)} · {firstEv.title}
                      </span>
                    ) : null}
                  </button>
                ) : (
                  '—'
                )}
              </dd>
            </div>
            <div>
              <dt className="text-[11.5px] font-semibold text-ink-faint">Mais recente</dt>
              <dd className="text-[15px] font-semibold text-ink">
                {lastEv ? (
                  <button type="button" className="text-left hover:underline" onClick={() => openEvent(lastEv.id)}>
                    {formatShortDate(lastEv.date!)}
                    <span className="block truncate text-xs font-normal text-ink-faint">{lastEv.title}</span>
                  </button>
                ) : (
                  '—'
                )}
              </dd>
            </div>
          </dl>
        </Card>

        <div className="flex flex-wrap gap-2">
          {b && (
            <span className="inline-flex items-center gap-2 rounded-full bg-gold/20 px-3 py-1 text-[13px] text-ink">
              <CakeSlice className="size-4 text-gold-ink" /> Aniversário: {b.label}
            </span>
          )}
          {topCats.map(([cid, n]) => (
            <span key={cid} className="inline-flex items-center gap-1.5 text-[13px] text-ink-faint">
              <CategoryBadge category={cats.get(cid) ?? primaryCategoryOf({ categories: [] } as never, cats)} size="sm" /> {n}
            </span>
          ))}
        </div>
        {person.notes && <p className="max-w-2xl text-[14px] leading-relaxed text-ink-soft">{person.notes}</p>}

        {(saidTo.length > 0 || withStories.length > 0 || authored.length > 0) && (
          <div className="grid gap-4 md:grid-cols-3">
            {saidTo.length > 0 && (
              <Card className="p-4">
                <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink">
                  <MessageCircle className="size-4 text-ink-faint" /> Disse para {person.nickname ?? person.name}
                </h2>
                <div className="flex flex-wrap gap-1.5">
                  {saidTo.map((w) => (
                    <Link
                      key={w.id}
                      to={`/dicionario?q=${encodeURIComponent(w.word)}`}
                      className="rounded-full border border-line px-3 py-1 font-display text-[15px] text-ink hover:border-line-strong"
                    >
                      {w.word}
                      {wordDate(w) && <span className="ml-1 font-sans text-[11px] text-ink-faint">{formatShortDate(wordDate(w)!)}</span>}
                    </Link>
                  ))}
                </div>
              </Card>
            )}
            {withStories.length > 0 && (
              <Card className="p-4">
                <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink">
                  <Quote className="size-4 text-ink-faint" /> Frases e histórias juntos
                </h2>
                <ul className="space-y-2 text-[14px] text-ink">
                  {withStories.slice(0, 4).map((s) => (
                    <li key={s.id}>{quoted(s.text)}</li>
                  ))}
                </ul>
              </Card>
            )}
            {authored.length > 0 && (
              <Card className="p-4">
                <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink">
                  <Mail className="size-4 text-ink-faint" /> {pluralize(authored.length, 'carta escrita', 'cartas escritas')}
                </h2>
                <ul className="space-y-1 text-[14px] text-ink">
                  {authored.map((l) => (
                    <li key={l.id}>
                      <Link to="/cartas" className="hover:underline">
                        {l.title}
                      </Link>{' '}
                      <span className="text-[11px] text-ink-faint">{formatShortDate(l.writtenAt)}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </div>
        )}

        <section aria-labelledby="person-tl">
          <h2 id="person-tl" className="mb-2 font-display text-2xl text-ink">
            Linha do tempo com {person.nickname ?? person.name}
          </h2>
          {mine.length ? (
            <VerticalTimeline events={mine} />
          ) : (
            <EmptyState kind="moon" title="Ainda sem memórias juntos" description={`Ao registrar uma memória, marque ${person.name} em “Pessoas presentes”.`} />
          )}
        </section>
      </div>
      <PersonForm open={editing} onClose={() => setEditing(false)} person={person} />
    </div>
  );
}
