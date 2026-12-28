import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import { ArrowRight, CakeSlice, CalendarHeart, Camera, Dices, Footprints, MessageCircle, PenLine, Shuffle, Sparkles, Star, Upload, Zap, Clock } from 'lucide-react';
import { useData } from '@/stores/data';
import { useUI } from '@/stores/ui';
import { useActiveEvents, useActivePeople, useCategories, useCategoryMap, useNow, useToday } from '@/hooks/useAppData';
import { ageAt, formatAgeLong, formatAgeLabel, nextAnnualDate, nextBirthday } from '@/lib/age';
import { diffDays, formatLongDate, formatShortDate, todayISO } from '@/lib/dates';
import { confirmedWords, countByCategory, countByMonth, countMedia, cumulative, discoverySummary, onThisDay } from '@/lib/stats';
import { formatNumber, lowerFirst, pluralize } from '@/lib/text';
import { coverMedia, eventAgeLabel, formatEventDate, importanceRank, importanceWeight, primaryCategoryOf, sortEvents } from '@/domain/events';
import { Button, Card, SectionTitle } from '@/components/ui/primitives';
import { EventCard, CategoryBadge } from '@/components/events/EventCard';
import { MediaImage, useMediaSrc, Avatar } from '@/components/media/Media';
import { CategoryIcon } from '@/components/ui/icons';
import { StarField, Sparkle } from '@/components/illustrations/Brand';
import { EmptyState } from '@/components/ui/feedback';
import { TIMELINE_MODES } from '@/components/layout/nav';
import { pickRandom } from '@/lib/random';
import { cn } from '@/lib/cn';
import type { MemoryEvent } from '@/domain/schema';

function OrbitPortrait() {
  const profile = useData((s) => s.profile);
  const categories = useCategories();
  const { src } = useMediaSrc(profile.heroBlobId ? { blobId: profile.heroBlobId, url: null } : null, 'full');
  const planets = categories.slice(0, 7);
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[380px]">
      <div className="absolute inset-[6%] rounded-full border border-line-strong/50" aria-hidden />
      <div className="absolute inset-[-2%] rounded-full border border-dashed border-line-strong/40" aria-hidden />
      <div className="absolute inset-0 animate-orbit" aria-hidden>
        {planets.map((c, i) => {
          const angle = (i / planets.length) * Math.PI * 2;
          const r = 50;
          return (
            <span
              key={c.id}
              className="absolute size-4 rounded-full shadow-soft ring-2 ring-bg sm:size-5"
              style={{ left: `${50 + r * Math.cos(angle)}%`, top: `${50 + r * Math.sin(angle)}%`, backgroundColor: c.color, transform: 'translate(-50%, -50%)' }}
              title={c.label}
            />
          );
        })}
      </div>
      <div className="absolute inset-[13%] overflow-hidden rounded-full bg-surface-2 shadow-lift ring-8 ring-surface" data-sensitive="media">
        {src ? (
          <img src={src} alt={`Retrato de ${profile.displayName}`} className="h-full w-full object-cover" />
        ) : (
          <Link to="/configuracoes" className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-sky/40 to-lilac/40 text-center text-ink-soft">
            <Camera className="size-7" />
            <span className="px-6 text-sm font-semibold">Adicionar foto principal</span>
          </Link>
        )}
      </div>
      <Sparkle size={22} className="absolute top-[4%] right-[14%] animate-twinkle text-gold" />
      <Sparkle size={12} className="absolute bottom-[10%] left-[6%] animate-twinkle text-sky-deep" />
    </div>
  );
}

function LiveAge() {
  const profile = useData((s) => s.profile);
  const now = useNow(1000);
  const today = todayISO(now);
  if (!profile.birthDate) {
    return (
      <div className="mt-6 rounded-2xl border border-dashed border-line-strong p-4 text-sm text-ink-soft">
        <p className="font-semibold text-ink">Data de nascimento pendente</p>
        <p className="mt-1">Informe a data em Configurações para calcular idades, capítulos e aniversários.</p>
        <Link to="/configuracoes" className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-ink underline">
          Completar perfil <ArrowRight className="size-3.5" />
        </Link>
      </div>
    );
  }
  const age = ageAt(profile.birthDate, today);
  let clock: string | null = null;
  if (profile.birthTime && /^\d{2}:\d{2}$/.test(profile.birthTime)) {
    const [h, m] = profile.birthTime.split(':').map(Number);
    const secondsToday = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
    let diff = secondsToday - (h * 3600 + m * 60);
    let days = age.totalDays;
    if (diff < 0) {
      diff += 86400;
      days -= 1;
    }
    const hh = Math.floor(diff / 3600);
    const mm = Math.floor((diff % 3600) / 60);
    const ss = diff % 60;
    clock = `${formatNumber(days)} dias completos, ${hh}h ${String(mm).padStart(2, '0')}min ${String(ss).padStart(2, '0')}s`;
  }
  return (
    <div className="mt-6">
      <p className="text-[11px] font-bold tracking-[0.18em] text-ink-faint uppercase">Idade agora</p>
      <p className="mt-1 font-display text-[26px] leading-tight text-ink sm:text-[30px]">{formatAgeLong(age)}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {[
          { v: age.years, l: age.years === 1 ? 'ano' : 'anos' },
          { v: age.months, l: age.months === 1 ? 'mês' : 'meses' },
          { v: age.days, l: age.days === 1 ? 'dia' : 'dias' },
        ].map((x) => (
          <span key={x.l} className="inline-flex items-baseline gap-1 rounded-2xl border border-line bg-surface px-3.5 py-2">
            <span className="font-display text-2xl text-ink tabular-nums">{x.v}</span>
            <span className="text-xs font-semibold text-ink-faint">{x.l}</span>
          </span>
        ))}
      </div>
      <p className="mt-3 flex items-center gap-1.5 text-sm text-ink-soft tabular-nums" aria-live="off">
        <Clock className="size-3.5 text-ink-faint" />
        {clock ?? `${formatNumber(age.totalDays)} dias de vida`}
      </p>
    </div>
  );
}

function Kpi({ value, label, icon: Icon, tone, to }: { value: number; label: string; icon: typeof Star; tone: string; to?: string }) {
  const body = (
    <div className="flex h-full items-center gap-3 rounded-[22px] border border-line bg-surface p-4 shadow-soft transition hover:-translate-y-0.5 hover:shadow-lift">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl" style={{ backgroundColor: `${tone}55`, color: '#243B53' }}>
        <Icon className="size-5" />
      </span>
      <span className="min-w-0">
        <span className="block font-display text-[26px] leading-none text-ink tabular-nums">{formatNumber(value)}</span>
        <span className="mt-1 block truncate text-xs font-semibold text-ink-faint">{label}</span>
      </span>
    </div>
  );
  return to ? <Link to={to}>{body}</Link> : body;
}

function SinceCards({ events, today, name }: { events: MemoryEvent[]; today: string; name: string }) {
  const cats = useCategoryMap();
  const items = useMemo(
    () =>
      events
        .filter((e) => e.isFirstTime && e.date && e.date <= today && e.datePrecision !== 'unknown')
        .sort((a, b) => importanceRank(b) - importanceRank(a) || b.date!.localeCompare(a.date!))
        .slice(0, 10)
        .sort((a, b) => b.date!.localeCompare(a.date!)),
    [events, today],
  );
  const openEvent = useUI((s) => s.openEvent);
  if (!items.length)
    return (
      <EmptyState
        compact
        kind="moon"
        title="Nenhuma primeira vez registrada ainda"
        description="Marque memórias como “primeira vez” para acompanhar há quanto tempo cada conquista aconteceu."
      />
    );
  return (
    <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 scrollbar-none sm:mx-0 sm:px-0">
      {items.map((e) => {
        const days = diffDays(e.date!, today);
        const cat = primaryCategoryOf(e, cats);
        const phrase = e.achievementPhrase ? `${name} ${lowerFirst(e.achievementPhrase)}.` : `${e.title}.`;
        return (
          <button
            key={e.id}
            type="button"
            onClick={() => openEvent(e.id)}
            className="group relative w-[230px] shrink-0 snap-start overflow-hidden rounded-[22px] border border-line bg-surface p-4 text-left shadow-soft transition hover:shadow-lift"
          >
            <span className="absolute -top-8 -right-8 size-24 rounded-full opacity-40 transition group-hover:scale-110" style={{ backgroundColor: cat.color }} aria-hidden />
            <CategoryIcon name={cat.icon} className="relative size-5" style={{ color: cat.colorDeep }} />
            <p className="relative mt-3 text-xs font-semibold text-ink-faint">Há</p>
            <p className="relative font-display text-[34px] leading-none text-ink tabular-nums">
              {formatNumber(days)} <span className="text-base text-ink-soft">{days === 1 ? 'dia' : 'dias'}</span>
            </p>
            <p className="relative mt-2 line-clamp-3 text-[13.5px] leading-snug text-ink-soft">{phrase}</p>
          </button>
        );
      })}
    </div>
  );
}

function UpcomingBirthdays({ today }: { today: string }) {
  const profile = useData((s) => s.profile);
  const people = useActivePeople();
  const list = useMemo(() => {
    const out: Array<{ key: string; name: string; date: string; days: number; detail: string; person?: (typeof people)[number] }> = [];
    if (profile.birthDate) {
      const b = nextBirthday(profile.birthDate, today);
      if (b) out.push({ key: 'child', name: profile.displayName, date: b.date, days: b.daysUntil, detail: `${b.turning} ${b.turning === 1 ? 'ano' : 'anos'}` });
      // Próximo "mêsversário" enquanto menor de 2 anos
      const age = ageAt(profile.birthDate, today);
      if (age.totalMonths < 24) {
        const nextMonth = age.totalMonths + 1;
        const d = new Date(Date.UTC(Number(profile.birthDate.slice(0, 4)), Number(profile.birthDate.slice(5, 7)) - 1 + nextMonth, 1));
        const dim = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
        const iso = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(Math.min(Number(profile.birthDate.slice(8, 10)), dim)).padStart(2, '0')}`;
        if (nextMonth % 12 !== 0) out.push({ key: 'monthly', name: `Mêsversário de ${profile.displayName}`, date: iso, days: diffDays(today, iso), detail: `${nextMonth} meses` });
      }
    }
    for (const p of people) {
      if (!p.birthday) continue;
      const n = nextAnnualDate(p.birthday, today);
      if (n) out.push({ key: p.id, name: p.name, date: n.date, days: n.daysUntil, detail: p.nickname ?? '', person: p });
    }
    return out.sort((a, b) => a.days - b.days).slice(0, 5);
  }, [profile, people, today]);
  if (!list.length) return <p className="text-sm text-ink-faint">Cadastre datas de aniversário no perfil e nas pessoas importantes.</p>;
  return (
    <ul className="space-y-2.5">
      {list.map((b) => (
        <li key={b.key} className="flex items-center gap-3">
          {b.person ? (
            <Avatar person={b.person} size={38} />
          ) : (
            <span className="flex size-[38px] shrink-0 items-center justify-center rounded-full bg-honey/50 text-navy">
              <CakeSlice className="size-4" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-ink">{b.name}</p>
            <p className="text-xs text-ink-faint">
              {formatShortDate(b.date, false)}
              {b.detail && ` · ${b.detail}`}
            </p>
          </div>
          <span className={cn('rounded-full px-2.5 py-1 text-xs font-bold tabular-nums', b.days === 0 ? 'bg-honey text-navy-900' : 'bg-surface-2 text-ink-soft')}>
            {b.days === 0 ? 'hoje!' : `em ${b.days} d`}
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function HomePage() {
  const navigate = useNavigate();
  const profile = useData((s) => s.profile);
  const words = useData((s) => s.words);
  const events = useActiveEvents();
  const categories = useCategories();
  const cats = useCategoryMap();
  const today = useToday();
  const setQuickAdd = useUI((s) => s.setQuickAddOpen);
  const setSurprise = useUI((s) => s.setSurpriseOpen);
  const openEvent = useUI((s) => s.openEvent);
  const name = profile.displayName;
  const [randomSeed, setRandomSeed] = useState(0);

  const stats = useMemo(() => {
    const media = countMedia(events);
    return {
      total: events.length,
      firsts: events.filter((e) => e.isFirstTime).length,
      words: confirmedWords(words).length,
      media: media.photos + media.videos,
      days: profile.birthDate ? Math.max(0, diffDays(profile.birthDate, today)) : 0,
    };
  }, [events, words, profile.birthDate, today]);

  const summary = useMemo(() => discoverySummary({ name, events, words, categories, today }), [name, events, words, categories, today]);
  const latest = useMemo(
    () =>
      sortEvents(
        events.filter((e) => e.date && e.date <= today),
        'desc',
      ).slice(0, 5),
    [events, today],
  );
  const last30 = useMemo(() => events.filter((e) => e.date && diffDays(e.date, today) >= 0 && diffDays(e.date, today) < 30), [events, today]);
  const last30Cats = useMemo(() => countByCategory(last30, categories).slice(0, 4), [last30, categories]);
  const last30Media = useMemo(() => countMedia(last30), [last30]);
  const thisDay = useMemo(() => onThisDay(events, today), [events, today]);
  const series = useMemo(() => cumulative(countByMonth(events)), [events]);
  const topCats = useMemo(() => countByCategory(events, categories).slice(0, 6), [events, categories]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const random = useMemo(() => pickRandom(events.filter((e) => importanceWeight(e) >= 3)), [events, randomSeed]);

  if (!events.length) {
    return (
      <div className="px-4 py-8 sm:px-6 lg:px-10">
        <section className="relative overflow-hidden rounded-[32px] border border-line bg-surface p-8 shadow-soft sm:p-12">
          <div className="grid items-center gap-10 lg:grid-cols-[1.1fr_1fr]">
            <div>
              <p className="text-[11px] font-bold tracking-[0.2em] text-ink-faint uppercase">Bem-vindo ao universo de</p>
              <h1 className="mt-2 font-display text-5xl text-ink">{name}</h1>
              <LiveAge />
              <div className="mt-8 flex flex-wrap gap-2">
                <Button variant="primary" size="lg" icon={<PenLine className="size-4" />} onClick={() => navigate('/memoria/nova')}>
                  Registrar a primeira memória
                </Button>
                <Button size="lg" icon={<Zap className="size-4" />} onClick={() => setQuickAdd(true)}>
                  Registro rápido
                </Button>
                <Button size="lg" variant="ghost" icon={<Upload className="size-4" />} onClick={() => navigate('/dados')}>
                  Importar memórias
                </Button>
              </div>
            </div>
            <OrbitPortrait />
          </div>
        </section>
        <EmptyState
          kind="telescope"
          title="O céu ainda está calmo"
          description="Cada memória registrada vira uma estrela. Comece por uma lembrança recente ou importe um arquivo JSON/CSV preparado antes."
          className="mt-6"
        />
      </div>
    );
  }

  return (
    <div className="space-y-10 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
      {/* HERÓI */}
      <section className="relative overflow-hidden rounded-[32px] border border-line bg-surface shadow-soft">
        <div className="pointer-events-none absolute inset-0 text-ink/15 dark:text-cream/20">
          <StarField count={46} />
        </div>
        <div className="relative grid items-center gap-8 p-6 sm:p-10 lg:grid-cols-[1.15fr_1fr] lg:gap-12 xl:p-12">
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
            <p className="text-[11px] font-bold tracking-[0.2em] text-ink-faint uppercase">O universo de</p>
            <h1 className="mt-1.5 font-display text-[48px] leading-none text-ink sm:text-[64px]">{name}</h1>
            {profile.fullName && (
              <p className="mt-2 text-[15px] text-ink-soft" data-sensitive="text">
                {profile.fullName}
              </p>
            )}
            {profile.birthDate && (
              <p className="mt-1 text-sm text-ink-faint" data-sensitive="text">
                {profile.sex === 'female' ? 'Nascida em' : profile.sex === 'male' ? 'Nascido em' : 'Nascimento:'} {formatLongDate(profile.birthDate)}
                {profile.birthTime && `, às ${profile.birthTime}`}
              </p>
            )}
            <LiveAge />
            {profile.coverQuote && <p className="mt-6 max-w-lg border-l-2 border-gold pl-4 font-display text-lg leading-relaxed text-ink-soft italic">{profile.coverQuote}</p>}
            <div className="mt-7 flex flex-wrap gap-2">
              <Button variant="primary" size="lg" icon={<PenLine className="size-4" />} onClick={() => navigate('/memoria/nova')}>
                Registrar nova memória
              </Button>
              <Button size="lg" icon={<Dices className="size-4" />} onClick={() => setSurprise(true)}>
                Memória surpresa
              </Button>
            </div>
          </motion.div>
          <OrbitPortrait />
        </div>
      </section>

      {/* INDICADORES */}
      <section aria-label="Indicadores" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <div className="col-span-2 md:col-span-1">
          <Kpi value={stats.days} label="dias desde o nascimento" icon={CalendarHeart} tone="#F2CE78" />
        </div>
        <Kpi value={stats.total} label="marcos registrados" icon={Star} tone="#A8C8E8" to="/explorar/vertical" />
        <Kpi value={stats.firsts} label="primeiras conquistas" icon={Sparkles} tone="#DF9678" to="/primeiras-vezes" />
        <Kpi value={stats.words} label="palavras confirmadas" icon={MessageCircle} tone="#B8A6D9" to="/dicionario" />
        <Kpi value={stats.media} label="fotos e vídeos" icon={Camera} tone="#A8C5AD" to="/explorar/galeria" />
      </section>

      {/* DESCOBERTAS */}
      <section className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <Card className="relative overflow-hidden p-6 sm:p-8">
          <div className="pointer-events-none absolute -top-16 -right-16 size-56 rounded-full bg-lilac/25 blur-2xl" aria-hidden />
          <p className="text-[11px] font-bold tracking-[0.18em] text-ink-faint uppercase">Resumo automático · últimos {summary.windowDays} dias</p>
          <h2 className="mt-2 font-display text-[28px] leading-tight text-ink">O que {name} anda descobrindo?</h2>
          <p className="mt-4 font-display text-xl leading-snug text-ink">{summary.headline}</p>
          <div className="mt-3 space-y-2 text-[15px] leading-relaxed text-ink-soft">
            {summary.paragraphs.map((p) => (
              <p key={p}>{p}</p>
            ))}
          </div>
          {summary.highlights.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-2">
              {summary.highlights.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => openEvent(e.id)}
                  className="inline-flex items-center gap-2 rounded-full border border-line bg-surface-2/70 py-1 pr-3 pl-1 text-[13px] font-semibold text-ink hover:border-line-strong"
                >
                  <span className="flex size-6 items-center justify-center rounded-full" style={{ backgroundColor: primaryCategoryOf(e, cats).color }}>
                    <CategoryIcon name={primaryCategoryOf(e, cats).icon} className="size-3.5 text-navy" />
                  </span>
                  {e.title}
                </button>
              ))}
            </div>
          )}
          <p className="mt-5 text-[11.5px] text-ink-faint">Gerado no próprio dispositivo a partir dos registros. Não é uma avaliação do desenvolvimento.</p>
        </Card>
        <Card className="p-6">
          <SectionTitle eyebrow="Últimos 30 dias" title="Resumo do mês" />
          <div className="grid grid-cols-3 gap-2 text-center">
            {[
              { v: last30.length, l: 'memórias' },
              { v: last30.filter((e) => e.isFirstTime).length, l: 'primeiras vezes' },
              { v: last30Media.photos + last30Media.videos, l: 'fotos e vídeos' },
            ].map((x) => (
              <div key={x.l} className="rounded-2xl bg-surface-2/70 px-2 py-3">
                <p className="font-display text-2xl text-ink tabular-nums">{x.v}</p>
                <p className="text-[11px] font-semibold text-ink-faint">{x.l}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 space-y-2">
            {last30Cats.length ? (
              last30Cats.map((c) => (
                <div key={c.id} className="flex items-center gap-3 text-sm">
                  <span className="w-36 truncate text-ink-soft">{c.label}</span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2">
                    <span className="block h-full rounded-full" style={{ width: `${(c.count / Math.max(...last30Cats.map((x) => x.count))) * 100}%`, backgroundColor: c.color }} />
                  </span>
                  <span className="w-5 text-right text-xs font-bold text-ink tabular-nums">{c.count}</span>
                </div>
              ))
            ) : (
              <p className="text-sm text-ink-faint">Sem registros nos últimos 30 dias.</p>
            )}
          </div>
        </Card>
      </section>

      {/* HÁ QUANTO TEMPO */}
      <section>
        <SectionTitle
          eyebrow="Contagem afetiva"
          title="Há quanto tempo…"
          action={
            <Link to="/primeiras-vezes" className="text-sm font-semibold text-ink-soft hover:text-ink">
              Todas as primeiras vezes →
            </Link>
          }
        />
        <SinceCards events={events} today={today} name={name} />
      </section>

      {/* LISTAS */}
      <section className="grid gap-5 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-1">
          <SectionTitle
            title="Últimos acontecimentos"
            action={
              <Link to="/explorar/vertical" className="text-xs font-semibold text-ink-soft hover:text-ink">
                ver tudo
              </Link>
            }
          />
          <div className="-mx-2 space-y-0.5">
            {latest.map((e) => (
              <EventCard key={e.id} event={e} variant="compact" />
            ))}
          </div>
        </Card>
        <Card className="p-5">
          <SectionTitle title="Próximos aniversários" />
          <UpcomingBirthdays today={today} />
        </Card>
        <Card className="p-5">
          <SectionTitle
            title="Neste dia"
            eyebrow={formatShortDate(today, false)}
            action={
              <Link to="/neste-dia" className="text-xs font-semibold text-ink-soft hover:text-ink">
                abrir
              </Link>
            }
          />
          {thisDay.length ? (
            <div className="-mx-2 space-y-0.5">
              {thisDay.slice(0, 4).map((e) => (
                <div key={e.id}>
                  <p className="px-2 text-[11px] font-bold text-gold-ink">Há {pluralize(Number(today.slice(0, 4)) - Number(e.date!.slice(0, 4)), 'ano', 'anos')}</p>
                  <EventCard event={e} variant="compact" />
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm leading-relaxed text-ink-faint">
              Nenhuma memória registrada nesta mesma data em anos anteriores — ainda. Volte amanhã para outra viagem no tempo.
            </p>
          )}
        </Card>
      </section>

      {/* MEMÓRIA ALEATÓRIA + GRÁFICOS */}
      <section className="grid gap-5 lg:grid-cols-[1fr_1.3fr]">
        {random && (
          <Card className="overflow-hidden">
            <button type="button" className="block w-full text-left" onClick={() => openEvent(random.id)} aria-label={`Abrir memória: ${random.title}`}>
              {coverMedia(random) ? (
                <MediaImage media={coverMedia(random)!} variant="full" className="aspect-[16/9] w-full" />
              ) : (
                <div className="flex aspect-[16/9] items-center justify-center night-sky text-cream/70">
                  <StarField count={30} />
                  <Sparkle size={40} className="text-honey" />
                </div>
              )}
            </button>
            <div className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold tracking-[0.18em] text-ink-faint uppercase">Memória aleatória</p>
                  <h3 className="mt-1 font-display text-xl text-ink">{random.title}</h3>
                  <p className="mt-1 text-xs text-ink-faint">
                    {formatEventDate(random)}
                    {eventAgeLabel(random, profile.birthDate) && ` · ${eventAgeLabel(random, profile.birthDate)}`}
                  </p>
                </div>
                <Button size="sm" icon={<Shuffle className="size-3.5" />} onClick={() => setRandomSeed((s) => s + 1)}>
                  Outra
                </Button>
              </div>
              {random.shortDescription && <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-ink-soft">{random.shortDescription}</p>}
            </div>
          </Card>
        )}
        <Card className="flex flex-col p-5">
          <SectionTitle
            eyebrow="Evolução dos registros"
            title={`${pluralize(events.length, 'memória', 'memórias')} no céu`}
            action={
              <Link to="/painel" className="text-xs font-semibold text-ink-soft hover:text-ink">
                painel completo
              </Link>
            }
          />
          <div className="h-40 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series} margin={{ top: 6, right: 4, left: 4, bottom: 0 }}>
                <defs>
                  <linearGradient id="home-area" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#B8A6D9" stopOpacity={0.65} />
                    <stop offset="100%" stopColor="#A8C8E8" stopOpacity={0.05} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="label" tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={40} />
                <Tooltip
                  cursor={{ stroke: 'var(--uv-line-strong)' }}
                  content={({ active, payload }) =>
                    active && payload?.[0] ? (
                      <div className="rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-soft">
                        <p className="font-semibold text-ink">{payload[0].payload.label}</p>
                        <p className="text-ink-soft">
                          {payload[0].payload.count} no mês · {payload[0].payload.total} no total
                        </p>
                      </div>
                    ) : null
                  }
                />
                <Area type="monotone" dataKey="total" stroke="#5F4B96" strokeWidth={2} fill="url(#home-area)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-4 mb-2 text-xs font-bold tracking-[0.12em] text-ink-faint uppercase">Categorias mais frequentes</p>
          <div className="flex flex-wrap gap-1.5">
            {topCats.map((c) => (
              <Link key={c.id} to="/painel" className="inline-flex">
                <CategoryBadge category={cats.get(c.id)!} size="sm" />
                <span className="sr-only">{c.count} memórias</span>
              </Link>
            ))}
          </div>
        </Card>
      </section>

      {/* ATALHOS */}
      <section>
        <SectionTitle eyebrow="Oito maneiras de ver a mesma história" title="Explorar" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {TIMELINE_MODES.map((m, i) => {
            const Icon = m.icon;
            const tones = ['#A8C8E8', '#A8C5AD', '#DF9678', '#F2CE78', '#B8A6D9', '#243B53', '#E5B5B5', '#8FC1B5'];
            return (
              <Link
                key={m.id}
                to={m.to}
                className="group relative overflow-hidden rounded-[22px] border border-line bg-surface p-4 shadow-soft transition hover:-translate-y-0.5 hover:shadow-lift"
              >
                <span
                  className="flex size-10 items-center justify-center rounded-2xl"
                  style={{ backgroundColor: `${tones[i]}${i === 5 ? '' : '66'}`, color: i === 5 ? '#F2CE78' : '#243B53' }}
                >
                  <Icon className="size-5" />
                </span>
                <p className="mt-3 font-display text-[17px] text-ink">{m.label}</p>
                <p className="mt-0.5 text-xs text-ink-faint">{m.description}</p>
                <ArrowRight className="absolute top-4 right-4 size-4 text-ink-faint opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100" />
              </Link>
            );
          })}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { to: '/maquina-do-tempo', label: 'Máquina do tempo', icon: Clock },
            { to: '/comparar', label: 'Compare dois momentos', icon: Footprints },
            { to: '/retrospectiva', label: 'Retrospectiva anual', icon: Sparkles },
            { to: '/pixels', label: 'Meu ano em pixels', icon: Star },
          ].map((x) => (
            <Link
              key={x.to}
              to={x.to}
              className="flex items-center gap-2.5 rounded-2xl border border-line bg-surface-2/60 px-4 py-3 text-sm font-semibold text-ink hover:bg-surface"
            >
              <x.icon className="size-4 text-ink-faint" /> {x.label}
            </Link>
          ))}
        </div>
      </section>

      {profile.birthDate && (
        <p className="text-center text-xs text-ink-faint">
          {name} tem {formatAgeLabel(ageAt(profile.birthDate, today))}. A frequência de registros mostra o que a família escolheu guardar — não a velocidade do desenvolvimento.
        </p>
      )}
    </div>
  );
}
