/**
 * Cartões da retrospectiva no formato de stories (9:16). Cada cartão é desenhado
 * em 360×640 px e ampliado na tela; a exportação gera 1080×1920.
 */
import type { ReactNode } from 'react';
import { Sparkles } from 'lucide-react';
import { StarField, Sparkle } from '@/components/illustrations/Brand';
import { MediaImage, Avatar } from '@/components/media/Media';
import { CategoryIcon } from '@/components/ui/icons';
import { formatAgeShort, safeAgeAt } from '@/lib/age';
import { formatShortDate, MONTHS_PT, MONTHS_SHORT_PT } from '@/lib/dates';
import { relationLabel } from '@/domain/labels';
import { pluralize, quoted } from '@/lib/text';
import { cn } from '@/lib/cn';
import type { Retrospective } from '@/lib/retrospective';

export const SLIDE_W = 360;
export const SLIDE_H = 640;

type Tone = 'night' | 'cream' | 'sky' | 'sage' | 'honey' | 'lilac' | 'rose';
const TONES: Record<Tone, { bg: string; ink: string; soft: string; accent: string }> = {
  night: { bg: 'linear-gradient(170deg,#0e1726 0%,#1b2f4a 60%,#243b53 100%)', ink: '#f6f1e6', soft: '#b9c6d8', accent: '#f2ce78' },
  cream: { bg: '#faf8f3', ink: '#243b53', soft: '#5f6f82', accent: '#c8942a' },
  sky: { bg: 'linear-gradient(180deg,#dbe8f5 0%,#a8c8e8 100%)', ink: '#17283a', soft: '#3c536b', accent: '#243b53' },
  sage: { bg: 'linear-gradient(180deg,#e3ede4 0%,#a8c5ad 100%)', ink: '#17283a', soft: '#3d5446', accent: '#243b53' },
  honey: { bg: 'linear-gradient(180deg,#fbf0d4 0%,#f2ce78 100%)', ink: '#2b2412', soft: '#5d4c22', accent: '#243b53' },
  lilac: { bg: 'linear-gradient(180deg,#ece6f6 0%,#b8a6d9 100%)', ink: '#1f1838', soft: '#463a66', accent: '#243b53' },
  rose: { bg: 'linear-gradient(180deg,#f7e8e8 0%,#e5b5b5 100%)', ink: '#3a1f22', soft: '#6b4246', accent: '#243b53' },
};

export interface SlideDef {
  id: string;
  label: string;
  render: () => ReactNode;
}

function Frame({ tone, children, stars }: { tone: Tone; children: ReactNode; stars?: boolean }) {
  const t = TONES[tone];
  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden" style={{ background: t.bg, color: t.ink, width: SLIDE_W, height: SLIDE_H }}>
      {stars && (
        <span style={{ color: t.accent }} className="opacity-70">
          <StarField count={46} seed={7} />
        </span>
      )}
      <div className="relative flex h-full flex-col px-7 pt-14 pb-9">{children}</div>
    </div>
  );
}

function Eyebrow({ children, tone }: { children: ReactNode; tone: Tone }) {
  return (
    <p className="text-[11px] font-bold tracking-[0.2em] uppercase" style={{ color: TONES[tone].soft }}>
      {children}
    </p>
  );
}

function Footer({ tone, name }: { tone: Tone; name: string }) {
  return (
    <p className="mt-auto flex items-center gap-1.5 pt-4 text-[10.5px] font-semibold tracking-[0.14em] uppercase" style={{ color: TONES[tone].soft }}>
      <Sparkle size={10} /> Universo {name}
    </p>
  );
}

function periodText(r: Retrospective): string {
  if (r.period.kind === 'vida') return r.period.n === 1 ? 'do nascimento ao 1º aniversário' : `do ${r.period.n - 1}º ao ${r.period.n}º aniversário`;
  const [fm, tm] = [Number(r.from.slice(5, 7)), Number(r.to.slice(5, 7))];
  return fm === 1 && tm === 12 ? `janeiro a dezembro de ${r.period.year}` : `${MONTHS_PT[fm - 1]} a ${MONTHS_PT[tm - 1]} de ${r.period.year}`;
}

/** Monta a sequência de cartões, pulando os que não têm dados. */
export function buildSlides(r: Retrospective, name: string, birthDate: string | null): SlideDef[] {
  const slides: SlideDef[] = [];
  const cover = r.photos[0];
  slides.push({
    id: 'capa',
    label: 'Capa',
    render: () => (
      <Frame tone="night" stars>
        <Eyebrow tone="night">{r.subtitle}</Eyebrow>
        <h2 className="mt-3 font-display text-[44px] leading-[1.02]" style={{ color: TONES.night.ink }}>
          {r.title}
        </h2>
        <p className="mt-3 text-[14px]" style={{ color: TONES.night.soft }}>
          {periodText(r)}
        </p>
        {cover && (
          <div className="mt-8 overflow-hidden rounded-[28px] ring-4 ring-white/10">
            <MediaImage media={cover.media} variant="full" className="aspect-[4/5] w-full" showTypeBadge={false} lazy={false} />
          </div>
        )}
        {!cover && (
          <div className="mt-12 flex justify-center">
            <span className="flex size-40 items-center justify-center rounded-full" style={{ background: 'radial-gradient(circle at 35% 35%,#f2ce78,#df9678 70%)' }}>
              <Sparkles className="size-14 text-[#243b53]" />
            </span>
          </div>
        )}
        <Footer tone="night" name={name} />
      </Frame>
    ),
  });

  slides.push({
    id: 'numeros',
    label: 'Em números',
    render: () => (
      <Frame tone="cream">
        <Eyebrow tone="cream">Em números</Eyebrow>
        <h2 className="mt-2 font-display text-[30px] leading-tight">O que ficou registrado</h2>
        <dl className="mt-7 grid grid-cols-2 gap-x-4 gap-y-6">
          {[
            [r.events.length, 'memórias'],
            [r.firsts.length, 'primeiras vezes'],
            [r.newWords.length, 'palavras novas no dicionário'],
            [r.photos.length ? r.events.reduce((n, e) => n + e.media.filter((m) => m.type === 'photo').length, 0) : 0, 'fotos'],
            [r.places, 'lugares'],
            [r.peopleCount, 'pessoas nas memórias'],
          ].map(([v, l]) => (
            <div key={l as string}>
              <dd className="font-display text-[46px] leading-none" style={{ color: TONES.cream.ink }}>
                {(v as number).toLocaleString('pt-BR')}
              </dd>
              <dt className="mt-1 text-[13px]" style={{ color: TONES.cream.soft }}>
                {l}
              </dt>
            </div>
          ))}
        </dl>
        <p className="mt-6 text-[11.5px] leading-snug" style={{ color: TONES.cream.soft }}>
          Contagens do que a família anotou — não medem desenvolvimento.
        </p>
        <Footer tone="cream" name={name} />
      </Frame>
    ),
  });

  if (r.events.length) {
    const max = Math.max(1, ...r.months.map((m) => m.count));
    const peak = r.months.reduce((a, b) => (b.count > a.count ? b : a), r.months[0]);
    const barW = Math.min(18, Math.floor(260 / r.months.length) - 4);
    slides.push({
      id: 'meses',
      label: 'Mês a mês',
      render: () => (
        <Frame tone="sky">
          <Eyebrow tone="sky">Mês a mês</Eyebrow>
          <h2 className="mt-2 font-display text-[30px] leading-tight">
            {MONTHS_PT[Number(peak.key.slice(5)) - 1].replace(/^./, (c) => c.toUpperCase())} foi o mês com mais registros
          </h2>
          <svg
            viewBox="0 0 306 250"
            className="mt-auto w-full"
            role="img"
            aria-label={r.months.map((m) => `${MONTHS_SHORT_PT[Number(m.key.slice(5)) - 1]}: ${m.count}`).join(', ')}
          >
            <line x1="0" x2="306" y1="220" y2="220" stroke="#3c536b" strokeOpacity="0.35" />
            {r.months.map((m, i) => {
              const slot = 306 / r.months.length;
              const h = (m.count / max) * 180;
              const x = i * slot + (slot - barW) / 2;
              return (
                <g key={m.key}>
                  {m.count > 0 && <path d={`M${x},220 v${-h + 4} a4,4 0 0 1 4,-4 h${barW - 8} a4,4 0 0 1 4,4 v${h - 4} z`} fill={m.key === peak.key ? '#243b53' : '#3c6a99'} />}
                  {m.key === peak.key && (
                    <text x={x + barW / 2} y={220 - h - 8} textAnchor="middle" fontSize="13" fontWeight="700" fill="#17283a">
                      {m.count}
                    </text>
                  )}
                  {(r.months.length <= 12 || i % 2 === 0) && (
                    <text x={x + barW / 2} y="240" textAnchor="middle" fontSize="10" fill="#3c536b">
                      {MONTHS_SHORT_PT[Number(m.key.slice(5)) - 1].slice(0, 1).toUpperCase()}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
          <Footer tone="sky" name={name} />
        </Frame>
      ),
    });
  }

  if (r.highlights.length) {
    slides.push({
      id: 'primeiras',
      label: 'Primeiras vezes',
      render: () => (
        <Frame tone="honey">
          <Eyebrow tone="honey">Primeiras vezes</Eyebrow>
          <h2 className="mt-2 font-display text-[30px] leading-tight">{pluralize(r.firsts.length, 'primeira vez', 'primeiras vezes')}</h2>
          <ol className="mt-6 space-y-3.5">
            {r.highlights.map((e) => {
              const age = safeAgeAt(birthDate, e.date);
              return (
                <li key={e.id} className="flex items-start gap-3">
                  <Sparkle size={14} className="mt-1 shrink-0" />
                  <span>
                    <span className="block font-display text-[18px] leading-snug">{e.title}</span>
                    <span className="text-[12px]" style={{ color: TONES.honey.soft }}>
                      {formatShortDate(e.date!, false)}
                      {age && !age.beforeBirth ? ` · ${formatAgeShort(age)}` : ''}
                    </span>
                  </span>
                </li>
              );
            })}
          </ol>
          <Footer tone="honey" name={name} />
        </Frame>
      ),
    });
  }

  if (r.photos.length >= 2) {
    const ph = r.photos.slice(0, 6);
    slides.push({
      id: 'fotos',
      label: 'Fotos',
      render: () => (
        <Frame tone="night" stars>
          <Eyebrow tone="night">Álbum</Eyebrow>
          <h2 className="mt-2 font-display text-[30px] leading-tight" style={{ color: TONES.night.ink }}>
            Alguns retratos do período
          </h2>
          <div className={cn('mt-6 grid gap-2', ph.length <= 2 ? 'grid-cols-1' : 'grid-cols-2')}>
            {ph.map((p) => (
              <MediaImage
                key={p.media.id}
                media={p.media}
                variant="full"
                className={cn('w-full rounded-2xl', ph.length <= 2 ? 'aspect-[16/10]' : ph.length <= 4 ? 'aspect-square' : 'aspect-[4/3]')}
                showTypeBadge={false}
                lazy={false}
              />
            ))}
          </div>
          <Footer tone="night" name={name} />
        </Frame>
      ),
    });
  }

  if (r.newWords.length) {
    const ws = r.newWords.slice(0, 22);
    slides.push({
      id: 'palavras',
      label: 'Palavras',
      render: () => (
        <Frame tone="lilac">
          <Eyebrow tone="lilac">Dicionário</Eyebrow>
          <h2 className="mt-2 font-display text-[30px] leading-tight">{pluralize(r.newWords.length, 'palavra nova', 'palavras novas')}</h2>
          <div className="mt-6 flex flex-wrap gap-x-3 gap-y-2">
            {ws.map((w, i) => (
              <span key={w.id} className="font-display leading-tight" style={{ fontSize: [26, 20, 17, 22, 18][i % 5] }}>
                {w.word}
              </span>
            ))}
            {r.newWords.length > ws.length && (
              <span className="self-end text-[13px]" style={{ color: TONES.lilac.soft }}>
                e mais {r.newWords.length - ws.length}
              </span>
            )}
          </div>
          <Footer tone="lilac" name={name} />
        </Frame>
      ),
    });
  }

  if (r.topPeople.length) {
    slides.push({
      id: 'pessoas',
      label: 'Pessoas',
      render: () => (
        <Frame tone="rose">
          <Eyebrow tone="rose">Por perto</Eyebrow>
          <h2 className="mt-2 font-display text-[30px] leading-tight">Quem esteve nas memórias</h2>
          <ul className="mt-6 space-y-3.5">
            {r.topPeople.map(({ person, count }) => (
              <li key={person.id} className="flex items-center gap-3">
                <Avatar person={person} size={46} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-display text-[19px]">{person.nickname ?? person.name}</span>
                  <span className="text-[12px]" style={{ color: TONES.rose.soft }}>
                    {relationLabel(person.relation)}
                  </span>
                </span>
                <span className="text-[13px] font-bold">{count}</span>
              </li>
            ))}
          </ul>
          <Footer tone="rose" name={name} />
        </Frame>
      ),
    });
  }

  if (r.topCategories.length) {
    const max = Math.max(...r.topCategories.map((c) => c.count));
    slides.push({
      id: 'categorias',
      label: 'Categorias',
      render: () => (
        <Frame tone="sage">
          <Eyebrow tone="sage">Assuntos</Eyebrow>
          <h2 className="mt-2 font-display text-[30px] leading-tight">O que mais apareceu</h2>
          <ul className="mt-7 space-y-4">
            {r.topCategories.map(({ category, count }) => (
              <li key={category.id}>
                <span className="mb-1 flex items-center gap-2 text-[14px] font-semibold">
                  <CategoryIcon name={category.icon} className="size-4" /> {category.label}
                  <span className="ml-auto text-[13px]">{count}</span>
                </span>
                <span className="block h-[14px] rounded-[4px]" style={{ width: `${Math.max(6, (count / max) * 100)}%`, backgroundColor: '#243b53' }} />
              </li>
            ))}
          </ul>
          <Footer tone="sage" name={name} />
        </Frame>
      ),
    });
  }

  if (r.growth) {
    const { first, last } = r.growth;
    const fmt = (v: number | null, unit: string, d: number) => (v === null ? '—' : `${v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d })} ${unit}`);
    slides.push({
      id: 'crescimento',
      label: 'Crescimento',
      render: () => (
        <Frame tone="cream">
          <Eyebrow tone="cream">Medidas registradas</Eyebrow>
          <h2 className="mt-2 font-display text-[30px] leading-tight">Crescendo</h2>
          <div className="mt-7 space-y-6">
            {(
              [
                ['Peso', first.weightKg, last.weightKg, 'kg', 2],
                ['Comprimento', first.lengthCm, last.lengthCm, 'cm', 1],
              ] as const
            ).map(([l, a, b, u, d]) =>
              a === null && b === null ? null : (
                <div key={l}>
                  <p className="text-[12px] font-semibold" style={{ color: TONES.cream.soft }}>
                    {l}
                  </p>
                  <p className="font-display text-[28px] leading-tight">
                    {fmt(a, u, d)} <span style={{ color: TONES.cream.soft }}>→</span> {fmt(b, u, d)}
                  </p>
                </div>
              ),
            )}
          </div>
          <p className="mt-5 text-[12px]" style={{ color: TONES.cream.soft }}>
            Medidas de {formatShortDate(first.date)} e {formatShortDate(last.date)}.
          </p>
          <Footer tone="cream" name={name} />
        </Frame>
      ),
    });
  }

  if (r.story) {
    const s = r.story;
    slides.push({
      id: 'frase',
      label: 'Frase',
      render: () => (
        <Frame tone="night" stars>
          <Eyebrow tone="night">Para não esquecer</Eyebrow>
          <p className="my-auto font-display text-[30px] leading-snug" style={{ color: TONES.night.ink }}>
            {s.kind === 'frase' ? quoted(s.text) : s.text}
          </p>
          {s.context && (
            <p className="text-[13px]" style={{ color: TONES.night.soft }}>
              {s.context}
            </p>
          )}
          <Footer tone="night" name={name} />
        </Frame>
      ),
    });
  }

  slides.push({
    id: 'fim',
    label: 'Encerramento',
    render: () => (
      <Frame tone="night" stars>
        <div className="my-auto text-center">
          <Sparkle size={28} className="mx-auto mb-5 text-[#f2ce78]" />
          <p className="font-display text-[34px] leading-tight" style={{ color: TONES.night.ink }}>
            Que venham muitas outras primeiras vezes.
          </p>
        </div>
        <Footer tone="night" name={name} />
      </Frame>
    ),
  });
  return slides;
}
