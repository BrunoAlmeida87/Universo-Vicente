import { useEffect, useMemo, useRef, useState } from 'react';
import { scaleLinear } from 'd3';
import { Link } from 'react-router';
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis } from 'recharts';
import { BookOpen, FileDown, FileSpreadsheet, Info, Pencil, Plus, Ruler, Stethoscope, Trash2, TriangleAlert } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, Card, Field, IconButton, Input, Segmented, Select, Switch, Textarea } from '@/components/ui/primitives';
import { Modal } from '@/components/ui/overlay';
import { EmptyState } from '@/components/ui/feedback';
import { TooltipBox } from '@/features/dashboard/ChartCard';
import { useChartTheme, type ChartTheme } from '@/features/dashboard/chartTheme';
import { useData } from '@/stores/data';
import { confirmDialog, toast, useUI } from '@/stores/ui';
import { useToday } from '@/hooks/useAppData';
import { newId, nowISO } from '@/lib/ids';
import { diffDays, formatShortDate } from '@/lib/dates';
import { formatAgeShort, safeAgeAt, formatMonthsShort } from '@/lib/age';
import {
  formatPercentile,
  formatZ,
  gains as computeGains,
  INDICATORS,
  loadWhoData,
  measurementRows,
  percentileCurves,
  standing,
  valueFor,
  whoUnavailableReason,
  type MeasurementRow,
  type WhoData,
  type WhoIndicator,
} from '@/lib/growth';
import { downloadBytes } from '@/services/backup';
import { cn } from '@/lib/cn';
import { MEASUREMENT_KINDS, type GrowthMeasurement } from '@/domain/schema';

const KIND_NAMES: Record<NonNullable<GrowthMeasurement['kind']>, string> = { consulta: 'Consulta', casa: 'Em casa', outro: 'Outro' };
const kindLabel = (k: GrowthMeasurement['kind']) => (k ? KIND_NAMES[k] : 'Não informado');
const num = (v: number | null | undefined, digits: number) =>
  v === null || v === undefined ? '—' : v.toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const signed = (v: number | null, digits: number, unit: string) =>
  v === null ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits })} ${unit}`;

/* ------------------------------------------------------------------ */
/* Formulário                                                          */
/* ------------------------------------------------------------------ */

interface FormState {
  date: string;
  weightKg: string;
  lengthCm: string;
  headCm: string;
  measurementMethod: '' | 'deitado' | 'em-pe';
  kind: GrowthMeasurement['kind'];
  professional: string;
  place: string;
  notes: string;
}

const parseNum = (s: string) => {
  const t = s.trim().replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
};

function GrowthForm({ open, onClose, initial, birthDate }: { open: boolean; onClose: () => void; initial: GrowthMeasurement | null; birthDate: string | null }) {
  const today = useToday();
  const upsert = useData((s) => s.upsert);
  const isDemo = useData((s) => s.isDemo);
  const blank = (): FormState => ({ date: today, weightKg: '', lengthCm: '', headCm: '', measurementMethod: '', kind: 'consulta', professional: '', place: '', notes: '' });
  const [f, setF] = useState<FormState>(blank);
  const [errors, setErrors] = useState<Partial<Record<keyof FormState | 'form', string>>>({});
  useEffect(() => {
    if (!open) return;
    setErrors({});
    setF(
      initial
        ? {
            date: initial.date,
            weightKg: initial.weightKg?.toString().replace('.', ',') ?? '',
            lengthCm: initial.lengthCm?.toString().replace('.', ',') ?? '',
            headCm: initial.headCm?.toString().replace('.', ',') ?? '',
            measurementMethod: initial.measurementMethod ?? '',
            kind: initial.kind,
            professional: initial.professional ?? '',
            place: initial.place ?? '',
            notes: initial.notes,
          }
        : blank(),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial]);
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((s) => ({ ...s, [k]: v }));
  const ageDays = birthDate && f.date ? diffDays(birthDate, f.date) : null;
  const suggestedMethod = ageDays !== null && ageDays >= 731 ? 'em pé (altura)' : 'deitado (comprimento)';

  const save = async () => {
    const e: typeof errors = {};
    const w = parseNum(f.weightKg);
    const l = parseNum(f.lengthCm);
    const h = parseNum(f.headCm);
    if (!f.date) e.date = 'Informe a data.';
    else if (f.date > today) e.date = 'A data não pode estar no futuro.';
    else if (birthDate && f.date < birthDate) e.date = 'A data é anterior ao nascimento.';
    if (Number.isNaN(w) || (w !== null && (w <= 0 || w > 200))) e.weightKg = 'Peso inválido (em kg, por exemplo 9,6).';
    if (Number.isNaN(l) || (l !== null && (l <= 0 || l > 250))) e.lengthCm = 'Medida inválida (em cm, por exemplo 75,5).';
    if (Number.isNaN(h) || (h !== null && (h <= 0 || h > 80))) e.headCm = 'Medida inválida (em cm).';
    if (w === null && l === null && h === null) e.form = 'Informe pelo menos uma medida.';
    setErrors(e);
    if (Object.keys(e).length) return;
    const now = nowISO();
    const item: GrowthMeasurement = {
      id: initial?.id ?? newId('growth'),
      date: f.date,
      weightKg: w,
      lengthCm: l,
      headCm: h,
      measurementMethod: l !== null ? f.measurementMethod || null : null,
      kind: f.kind,
      professional: f.professional.trim() || null,
      place: f.place.trim() || null,
      notes: f.notes.trim(),
      eventId: initial?.eventId ?? null,
      isDemo: initial?.isDemo ?? isDemo,
      deletedAt: null,
      createdAt: initial?.createdAt ?? now,
      updatedAt: now,
    };
    await upsert('growth', item);
    toast({ kind: 'success', title: initial ? 'Medida atualizada' : 'Medida registrada' });
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initial ? 'Editar medida' : 'Nova medida'}
      description="Preencha só o que foi medido. Deixe em branco o que não foi."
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
        <Field label="Data" error={errors.date} hint={birthDate && ageDays !== null && ageDays >= 0 ? `Idade: ${formatAgeShort(safeAgeAt(birthDate, f.date)!)}` : undefined}>
          <Input type="date" value={f.date} max={today} min={birthDate ?? undefined} onChange={(e) => set('date', e.target.value)} />
        </Field>
        <Field label="Tipo">
          <Select value={f.kind ?? ''} onChange={(e) => set('kind', (e.target.value || null) as GrowthMeasurement['kind'])}>
            <option value="">Não informado</option>
            {MEASUREMENT_KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_NAMES[k]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Peso (kg)" error={errors.weightKg} optional>
          <Input inputMode="decimal" placeholder="ex.: 9,6" value={f.weightKg} onChange={(e) => set('weightKg', e.target.value)} />
        </Field>
        <Field label="Perímetro cefálico (cm)" error={errors.headCm} optional>
          <Input inputMode="decimal" placeholder="ex.: 46" value={f.headCm} onChange={(e) => set('headCm', e.target.value)} />
        </Field>
        <Field label="Comprimento ou altura (cm)" error={errors.lengthCm} optional>
          <Input inputMode="decimal" placeholder="ex.: 75,5" value={f.lengthCm} onChange={(e) => set('lengthCm', e.target.value)} />
        </Field>
        <Field label="Como foi medido" hint={`A OMS usa ${suggestedMethod} nesta idade. Se foi diferente, as curvas ajustam 0,7 cm.`}>
          <Select value={f.measurementMethod} onChange={(e) => set('measurementMethod', e.target.value as FormState['measurementMethod'])} disabled={!f.lengthCm.trim()}>
            <option value="">Não informado</option>
            <option value="deitado">Deitado (comprimento)</option>
            <option value="em-pe">Em pé (altura)</option>
          </Select>
        </Field>
        <Field label="Profissional" optional>
          <Input value={f.professional} onChange={(e) => set('professional', e.target.value)} placeholder="ex.: Dra. ..." />
        </Field>
        <Field label="Local" optional>
          <Input value={f.place} onChange={(e) => set('place', e.target.value)} placeholder="ex.: consultório, casa" />
        </Field>
        <Field label="Observações" optional className="sm:col-span-2">
          <Textarea rows={3} value={f.notes} onChange={(e) => set('notes', e.target.value)} />
        </Field>
      </div>
      {errors.form && (
        <p role="alert" className="mt-3 text-sm font-semibold text-terracotta-deep dark:text-terracotta">
          {errors.form}
        </p>
      )}
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Gráfico                                                             */
/* ------------------------------------------------------------------ */

type Range = 'auto' | '24' | '60';

interface ChildPoint {
  x: number;
  y: number;
  row: MeasurementRow;
}

function GrowthChart({
  indicator,
  rows,
  who,
  sex,
  showCurves,
  range,
  currentAgeDays,
  theme,
  chartRef,
  birthDate,
}: {
  birthDate: string | null;
  indicator: WhoIndicator;
  rows: MeasurementRow[];
  who: WhoData | null;
  sex: 'male' | 'female' | null;
  showCurves: boolean;
  range: Range;
  currentAgeDays: number | null;
  theme: ChartTheme;
  chartRef: React.RefObject<HTMLDivElement | null>;
}) {
  const meta = INDICATORS[indicator];
  const points: ChildPoint[] = rows.flatMap((r) => {
    const v = valueFor(r, indicator);
    return v !== null && r.ageDays !== null && r.ageDays >= 0 ? [{ x: r.ageDays / 30.4375, y: v, row: r }] : [];
  });
  const lastAge = Math.max(currentAgeDays ?? 0, ...points.map((p) => p.x * 30.4375));
  const maxDays = range === '24' ? 730 : range === '60' ? 1826 : Math.min(1826, Math.max(183, Math.ceil((lastAge + 45) / 30.4375) * 30.4375));
  const curves = useMemo(
    () =>
      who && sex && showCurves
        ? percentileCurves(who.indicators[indicator][sex], 0, Math.round(maxDays), maxDays > 900 ? 14 : 7).map((c) => ({ ...c, band: [c.p3, c.p97] as [number, number] }))
        : [],
    [who, sex, showCurves, indicator, maxDays],
  );
  const visiblePoints = points.filter((p) => p.x <= maxDays / 30.4375 + 0.01);
  const ys = [...visiblePoints.map((p) => p.y), ...curves.flatMap((c) => [c.p3, c.p97])];
  // Escala "redonda" (2, 4, 6… ou 45, 50, 55…) cobrindo medidas e curvas.
  const yScale = scaleLinear()
    .domain(ys.length ? [Math.min(...ys) * 0.97, Math.max(...ys) * 1.02] : [0, 10])
    .nice(6);
  const [yMin, yMax] = yScale.domain();
  const yTicks = yScale.ticks(6);
  const maxMonths = maxDays / 30.4375;
  const step = maxMonths > 36 ? 6 : maxMonths > 12 ? 3 : 1;
  const ticks = Array.from({ length: Math.floor(maxMonths / step) + 1 }, (_, i) => i * step);
  const curveColor = theme.textSoft;

  if (!points.length && !curves.length)
    return (
      <p className="flex h-72 items-center justify-center rounded-2xl bg-surface-2/60 px-4 text-center text-sm text-ink-faint">
        Nenhuma medida de {meta.short.toLowerCase()} registrada.
      </p>
    );

  const Dot = (props: { cx?: number; cy?: number }) => {
    const { cx = 0, cy = 0 } = props;
    return (
      <g className="cursor-default">
        <circle cx={cx} cy={cy} r={12} fill="transparent" />
        <circle cx={cx} cy={cy} r={4.5} fill={theme.series[0]} stroke={theme.surface} strokeWidth={2} />
      </g>
    );
  };

  return (
    <div ref={chartRef} className="h-80 bg-surface sm:h-96" data-sensitive="text">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart margin={{ top: 10, right: curves.length ? 40 : 12, left: -4, bottom: 4 }}>
          <CartesianGrid stroke={theme.grid} />
          <XAxis
            type="number"
            dataKey="x"
            domain={[0, maxMonths]}
            ticks={ticks}
            allowDataOverflow
            tickFormatter={(v: number) => (v === 0 ? '0' : formatMonthsShort(Math.round(v)))}
            tick={{ fill: theme.textSoft, fontSize: 11 }}
            tickLine={false}
            axisLine={{ stroke: theme.axis }}
          />
          <YAxis type="number" domain={[yMin, yMax]} ticks={yTicks} tick={{ fill: theme.textSoft, fontSize: 11 }} tickLine={false} axisLine={false} width={44} />
          {curves.length > 0 && (
            <>
              <Area
                data={curves}
                dataKey="band"
                xAxisId={0}
                type="monotone"
                stroke="none"
                fill={theme.series[0]}
                fillOpacity={0.06}
                isAnimationActive={false}
                tooltipType="none"
                activeDot={false}
                name="Faixa P3–P97"
              />
              {(['p3', 'p15', 'p50', 'p85', 'p97'] as const).map((k) => (
                <Line
                  key={k}
                  data={curves.map((c) => ({ x: c.ageMonths, [k]: c[k] }))}
                  dataKey={k}
                  type="monotone"
                  stroke={curveColor}
                  strokeOpacity={k === 'p50' ? 0.9 : 0.55}
                  strokeWidth={k === 'p50' ? 1.5 : 1}
                  strokeDasharray={k === 'p3' || k === 'p97' ? '6 4' : undefined}
                  dot={false}
                  activeDot={false}
                  isAnimationActive={false}
                  tooltipType="none"
                />
              ))}
            </>
          )}
          <Scatter
            data={visiblePoints}
            dataKey="y"
            shape={<Dot />}
            line={{ stroke: theme.series[0], strokeWidth: 2 }}
            lineJointType="monotoneX"
            isAnimationActive={false}
            name={meta.short}
          />
          <Tooltip
            cursor={false}
            content={({ active, payload }) => {
              const p = active ? (payload?.find((x) => (x.payload as ChildPoint)?.row)?.payload as ChildPoint | undefined) : undefined;
              if (!p) return null;
              const st = who && sex ? standing(who, sex, indicator, p.row.ageDays, p.y) : null;
              const rowsTip: Array<{ label: string; value: string; color?: string }> = [{ label: meta.unit, value: num(p.y, meta.digits), color: theme.series[0] }];
              if (st) rowsTip.push({ label: `percentil (escore z ${formatZ(st.z)})`, value: formatPercentile(st.percentile) });
              const age = safeAgeAt(birthDate, p.row.measurement.date);
              return (
                <TooltipBox
                  title={`${formatShortDate(p.row.measurement.date)}${age ? ` · ${formatAgeShort(age)}` : ''}`}
                  rows={rowsTip}
                  hint={
                    indicator === 'lhfa' && p.row.lengthAdjustment
                      ? `Medida ${num(p.row.lengthCm, 1)} cm, ajustada ${p.row.lengthAdjustment > 0 ? '+' : '−'}0,7 cm pelo método`
                      : undefined
                  }
                />
              );
            }}
          />
        </ComposedChart>
      </ResponsiveContainer>
      {curves.length > 0 && <span className="sr-only">Curvas de referência da OMS: percentis 3, 15, 50, 85 e 97.</span>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Página                                                              */
/* ------------------------------------------------------------------ */

export default function GrowthPage() {
  const profile = useData((s) => s.profile);
  const all = useData((s) => s.growth);
  const softDelete = useData((s) => s.softDelete);
  const restore = useData((s) => s.restore);
  const openEvent = useUI((s) => s.openEvent);
  const events = useData((s) => s.events);
  const eventIds = useMemo(() => new Set(events.filter((e) => !e.deletedAt).map((e) => e.id)), [events]);
  const theme = useChartTheme();
  const today = useToday();
  const [who, setWho] = useState<WhoData | null>(null);
  const [whoLoading, setWhoLoading] = useState(true);
  const [indicator, setIndicator] = useState<WhoIndicator>('wfa');
  const [showCurves, setShowCurves] = useState(true);
  const [range, setRange] = useState<Range>('auto');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<GrowthMeasurement | null>(null);
  const [busy, setBusy] = useState(false);
  const chartRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    void loadWhoData().then((d) => {
      if (!alive) return;
      setWho(d);
      setWhoLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  const birthDate = profile.birthDate;
  const rows = useMemo(() => measurementRows(all, birthDate), [all, birthDate]);
  const gainList = useMemo(() => computeGains(rows), [rows]);
  const reason = whoLoading ? null : whoUnavailableReason(who, profile);
  const curvesAvailable = !reason && !!who && !!profile.sex;
  const currentAgeDays = birthDate ? diffDays(birthDate, today) : null;
  const beyondWho = who && currentAgeDays !== null && currentAgeDays > who.maxAgeDays;
  const sex = profile.sex;

  const latest = (pick: (r: MeasurementRow) => number | null) => [...rows].reverse().find((r) => pick(r) !== null) ?? null;
  const tiles = (['wfa', 'lhfa', 'hcfa', 'bfa'] as const).map((ind) => {
    const pick = (r: MeasurementRow) => (ind === 'lhfa' ? r.lengthCm : valueFor(r, ind));
    const r = latest(pick);
    const st = r && curvesAvailable && who && sex ? standing(who, sex, ind, r.ageDays, valueFor(r, ind)) : null;
    return { ind, row: r, value: r ? pick(r) : null, st };
  });

  const openNew = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const remove = async (m: GrowthMeasurement) => {
    const ok = await confirmDialog({
      title: 'Excluir esta medida?',
      description: `Medida de ${formatShortDate(m.date)}. Ela vai para a lixeira (Backup e dados) e pode ser restaurada.`,
      confirmLabel: 'Excluir',
      tone: 'danger',
    });
    if (!ok) return;
    await softDelete('growth', m.id);
    toast({ kind: 'success', title: 'Medida excluída', action: { label: 'Desfazer', onClick: () => void restore('growth', m.id) } });
  };

  const tableRows = rows.map((r) => [
    formatShortDate(r.measurement.date),
    r.ageDays !== null && r.ageDays >= 0 && birthDate ? formatAgeShort(safeAgeAt(birthDate, r.measurement.date)!) : '—',
    num(r.weightKg, 2),
    r.lengthCm === null ? '—' : `${num(r.lengthCm, 1)}${r.measurement.measurementMethod ? ` (${r.measurement.measurementMethod === 'deitado' ? 'deitado' : 'em pé'})` : ''}`,
    num(r.headCm, 1),
    num(r.bmi, 1),
    kindLabel(r.measurement.kind),
    [r.measurement.professional, r.measurement.place, r.measurement.notes].filter(Boolean).join(' · '),
  ]);
  const gainRows = gainList.map((g) => [
    `${formatShortDate(g.from.measurement.date)} → ${formatShortDate(g.to.measurement.date)}`,
    String(g.days),
    g.weightG === null ? '—' : signed(g.weightG, 0, 'g'),
    g.weightGPerDay === null ? '—' : num(g.weightGPerDay, 1),
    signed(g.lengthCm, 1, 'cm'),
    g.lengthCmPerMonth === null ? '—' : num(g.lengthCmPerMonth, 1),
    signed(g.headCm, 1, 'cm'),
  ]);
  const standingRows =
    curvesAvailable && who && sex
      ? rows.map((r) => [
          formatShortDate(r.measurement.date),
          ...(['wfa', 'lhfa', 'hcfa', 'bfa'] as const).map((ind) => {
            const st = standing(who, sex, ind, r.ageDays, valueFor(r, ind));
            return st ? `P${formatPercentile(st.percentile)} (z ${formatZ(st.z)})` : '—';
          }),
        ])
      : null;

  const exportCsv = () => {
    const head = [
      'data',
      'idade_dias',
      'peso_kg',
      'comprimento_cm',
      'metodo',
      'comprimento_ajustado_cm',
      'perimetro_cefalico_cm',
      'imc',
      'tipo',
      'profissional',
      'local',
      'observacoes',
    ];
    const esc = (v: string | number | null) => {
      const s = v === null ? '' : String(v);
      const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      return /[",;\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
    };
    const lines = rows.map((r) =>
      [
        r.measurement.date,
        r.ageDays,
        r.weightKg,
        r.lengthCm,
        r.measurement.measurementMethod,
        r.lengthForCurve !== null ? +r.lengthForCurve.toFixed(1) : null,
        r.headCm,
        r.bmi !== null ? +r.bmi.toFixed(2) : null,
        r.measurement.kind,
        r.measurement.professional,
        r.measurement.place,
        r.measurement.notes,
      ]
        .map(esc)
        .join(','),
    );
    downloadBytes('\uFEFF' + [head.join(','), ...lines].join('\r\n'), `universo-vicente-crescimento-${today}.csv`, 'text/csv;charset=utf-8');
  };

  const exportPdf = async () => {
    setBusy(true);
    try {
      let chartPng = null;
      if (chartRef.current) {
        const { toPng } = await import('html-to-image');
        const node = chartRef.current;
        const dataUrl = await toPng(node, { pixelRatio: 2, backgroundColor: '#ffffff' });
        chartPng = {
          dataUrl,
          width: node.offsetWidth,
          height: node.offsetHeight,
          title: INDICATORS[indicator].label + (curvesAvailable && showCurves ? ' — curvas da OMS (P3, P15, P50, P85, P97)' : ''),
        };
      }
      const { exportGrowthPdf } = await import('@/services/pdf');
      const blob = await exportGrowthPdf({
        childName: profile.displayName || 'Vicente',
        rows: tableRows,
        gains: gainRows,
        standings: standingRows,
        whoSource: curvesAvailable && who ? `${who.source} (${who.reference})` : null,
        chartPng,
      });
      downloadBytes(new Uint8Array(await blob.arrayBuffer()), `universo-vicente-crescimento-${today}.pdf`, 'application/pdf');
    } catch (err) {
      toast({ kind: 'error', title: 'Não foi possível gerar o PDF', description: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const consultas = rows.filter((r) => r.measurement.kind === 'consulta' && (r.measurement.professional || r.measurement.place || r.measurement.notes)).reverse();

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Vicente"
        title="Crescimento"
        description="Peso, comprimento, perímetro cefálico e IMC ao longo do tempo, com as curvas oficiais da OMS como referência."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button icon={<FileSpreadsheet className="size-4" />} onClick={exportCsv} disabled={!rows.length}>
              CSV
            </Button>
            <Button icon={<FileDown className="size-4" />} onClick={() => void exportPdf()} disabled={!rows.length || busy}>
              {busy ? 'Gerando…' : 'PDF'}
            </Button>
            <Button variant="primary" icon={<Plus className="size-4" />} onClick={openNew}>
              Nova medida
            </Button>
          </div>
        }
      />
      <div className="space-y-5 px-4 sm:px-6 lg:px-10">
        <p className="flex gap-2.5 rounded-2xl border border-sky/60 bg-sky/15 px-4 py-3 text-[13.5px] text-ink">
          <Info className="mt-0.5 size-4 shrink-0 text-sky-deep" />
          <span>
            Este é um registro da família, não uma avaliação. As curvas da OMS descrevem como crianças saudáveis crescem em média; cada criança tem o próprio caminho. O app mostra
            percentis calculados pelas tabelas oficiais, mas <strong>não interpreta</strong> os resultados — converse com o pediatra sobre eles.
          </span>
        </p>

        {!rows.length ? (
          <EmptyState
            kind="growth"
            title="Nenhuma medida ainda"
            description="Registre peso, comprimento e perímetro cefálico das consultas ou de casa para acompanhar o crescimento."
            action={
              <Button variant="primary" icon={<Plus className="size-4" />} onClick={openNew}>
                Registrar primeira medida
              </Button>
            }
          />
        ) : (
          <>
            <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Últimas medidas">
              {tiles.map((t) => (
                <Card key={t.ind} className="p-4">
                  <p className="text-[12.5px] font-semibold text-ink-faint">{INDICATORS[t.ind].short === 'Comprimento' ? 'Comprimento/altura' : INDICATORS[t.ind].short}</p>
                  {t.row && t.value !== null ? (
                    <>
                      <p className="mt-1 text-[26px] leading-none font-semibold text-ink" data-sensitive="text">
                        {num(t.value, INDICATORS[t.ind].digits)} <span className="text-sm font-medium text-ink-faint">{INDICATORS[t.ind].unit}</span>
                      </p>
                      <p className="mt-1.5 text-[11.5px] text-ink-faint">
                        {formatShortDate(t.row.measurement.date)}
                        {t.st && <span data-sensitive="text"> · percentil {formatPercentile(t.st.percentile)}</span>}
                      </p>
                    </>
                  ) : (
                    <p className="mt-2 text-sm text-ink-faint">Sem registro</p>
                  )}
                </Card>
              ))}
            </section>

            <Card className="p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Segmented<WhoIndicator>
                  ariaLabel="Medida"
                  value={indicator}
                  onChange={setIndicator}
                  options={[
                    { value: 'wfa', label: 'Peso' },
                    { value: 'lhfa', label: 'Comprimento' },
                    { value: 'hcfa', label: 'Perímetro cefálico' },
                    { value: 'bfa', label: 'IMC' },
                  ]}
                />
                <div className="flex flex-wrap items-center gap-3">
                  <Segmented<Range>
                    ariaLabel="Período do gráfico"
                    size="sm"
                    value={range}
                    onChange={setRange}
                    options={[
                      { value: 'auto', label: 'Até hoje' },
                      { value: '24', label: '0–2 anos' },
                      { value: '60', label: '0–5 anos' },
                    ]}
                  />
                  <Switch checked={showCurves && curvesAvailable} onChange={setShowCurves} disabled={!curvesAvailable} label="Curvas da OMS" />
                </div>
              </div>
              <h2 className="mt-4 font-display text-lg text-ink">
                {INDICATORS[indicator].label} <span className="text-sm font-normal text-ink-faint">({INDICATORS[indicator].unit})</span>
              </h2>
              {curvesAvailable && showCurves && (
                <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-ink-soft">
                  <li className="inline-flex items-center gap-1.5">
                    <span aria-hidden className="h-[2px] w-3.5 rounded-full" style={{ backgroundColor: theme.series[0] }} />
                    {profile.displayName || 'Vicente'}
                  </li>
                  <li className="inline-flex items-center gap-1.5">
                    <span aria-hidden className="h-[1.5px] w-3.5" style={{ backgroundColor: theme.textSoft }} />
                    Mediana (P50)
                  </li>
                  <li className="inline-flex items-center gap-1.5">
                    <span aria-hidden className="h-px w-3.5 opacity-60" style={{ backgroundColor: theme.textSoft }} />
                    P15 e P85
                  </li>
                  <li className="inline-flex items-center gap-1.5">
                    <span aria-hidden className="w-3.5 border-t border-dashed" style={{ borderColor: theme.textSoft }} />
                    P3 e P97
                  </li>
                </ul>
              )}
              <div className="mt-3">
                <GrowthChart
                  indicator={indicator}
                  rows={rows}
                  who={who}
                  sex={sex}
                  showCurves={showCurves && curvesAvailable}
                  range={range}
                  currentAgeDays={currentAgeDays}
                  theme={theme}
                  chartRef={chartRef}
                  birthDate={birthDate}
                />
              </div>
              {reason && (
                <p className="mt-3 flex gap-2 rounded-2xl bg-gold/15 px-3.5 py-2.5 text-[13px] text-ink">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0 text-gold-ink" />
                  <span>
                    {reason === 'no-data' &&
                      'Curvas da OMS desativadas: as tabelas oficiais não estão incluídas nesta versão do aplicativo. As medidas continuam registradas normalmente.'}
                    {reason === 'no-sex' && (
                      <>
                        Curvas da OMS desativadas: as tabelas são separadas por sexo. Informe-o em{' '}
                        <Link to="/configuracoes" className="font-semibold underline">
                          Configurações › Perfil
                        </Link>{' '}
                        para ver as curvas.
                      </>
                    )}
                    {reason === 'no-birth' && (
                      <>
                        Curvas da OMS desativadas: informe a data de nascimento em{' '}
                        <Link to="/configuracoes" className="font-semibold underline">
                          Configurações
                        </Link>
                        .
                      </>
                    )}
                  </span>
                </p>
              )}
              {beyondWho && (
                <p className="mt-3 text-[13px] text-ink-faint">As curvas da OMS deste aplicativo cobrem do nascimento aos 5 anos; medidas posteriores aparecem sem referência.</p>
              )}
              {indicator === 'lhfa' && (
                <p className="mt-2 text-xs text-ink-faint">
                  Até 2 anos a OMS usa o comprimento deitado e, depois, a altura em pé. Medidas feitas do outro jeito são ajustadas em 0,7 cm no gráfico.
                </p>
              )}
              {curvesAvailable && who && (
                <p className="mt-2 text-xs text-ink-faint">
                  Fonte:{' '}
                  <a href={who.reference} target="_blank" rel="noreferrer noopener" className="underline">
                    Padrões de Crescimento Infantil da OMS
                  </a>{' '}
                  (tabelas LMS oficiais, 0–5 anos).
                </p>
              )}
            </Card>

            <Card className="overflow-hidden">
              <div className="flex items-center justify-between gap-3 px-4 pt-4 sm:px-5">
                <h2 className="flex items-center gap-2 font-display text-lg text-ink">
                  <Ruler className="size-4 text-ink-faint" /> Medidas
                </h2>
                <span className="text-[13px] text-ink-faint">{rows.length}</span>
              </div>
              <div className="relative mt-3 overflow-x-auto">
                <table className="w-full min-w-[720px] text-[13px]">
                  <caption className="sr-only">Medidas registradas</caption>
                  <thead className="bg-surface-2 text-left text-ink-soft">
                    <tr>
                      {['Data', 'Idade', 'Peso (kg)', 'Comprimento (cm)', 'PC (cm)', 'IMC', 'Tipo', ''].map((h, i) => (
                        <th key={h || i} scope="col" className={cn('px-3 py-2 font-semibold', i >= 2 && i <= 5 && 'text-right')}>
                          {h || <span className="sr-only">Ações</span>}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {[...rows].reverse().map((r) => (
                      <tr key={r.measurement.id} className="border-t border-line">
                        <td className="px-3 py-2 text-ink">{formatShortDate(r.measurement.date)}</td>
                        <td className="px-3 py-2 text-ink-soft">
                          {birthDate && r.ageDays !== null && r.ageDays >= 0 ? formatAgeShort(safeAgeAt(birthDate, r.measurement.date)!) : '—'}
                        </td>
                        <td className="px-3 py-2 text-right text-ink tabular-nums" data-sensitive="text">
                          {num(r.weightKg, 2)}
                        </td>
                        <td className="px-3 py-2 text-right text-ink tabular-nums" data-sensitive="text">
                          {num(r.lengthCm, 1)}
                          {r.measurement.measurementMethod && (
                            <span className="ml-1 text-[11px] text-ink-faint">{r.measurement.measurementMethod === 'deitado' ? 'deitado' : 'em pé'}</span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right text-ink tabular-nums" data-sensitive="text">
                          {num(r.headCm, 1)}
                        </td>
                        <td className="px-3 py-2 text-right text-ink tabular-nums" data-sensitive="text">
                          {num(r.bmi, 1)}
                        </td>
                        <td className="px-3 py-2 text-ink-soft">{kindLabel(r.measurement.kind)}</td>
                        <td className="px-2 py-1 text-right whitespace-nowrap">
                          {r.measurement.eventId && eventIds.has(r.measurement.eventId) && (
                            <IconButton label={`Abrir a memória da medida de ${formatShortDate(r.measurement.date)}`} size="sm" onClick={() => openEvent(r.measurement.eventId!)}>
                              <BookOpen className="size-3.5" />
                            </IconButton>
                          )}
                          <IconButton
                            label={`Editar medida de ${formatShortDate(r.measurement.date)}`}
                            size="sm"
                            onClick={() => {
                              setEditing(r.measurement);
                              setFormOpen(true);
                            }}
                          >
                            <Pencil className="size-3.5" />
                          </IconButton>
                          <IconButton label={`Excluir medida de ${formatShortDate(r.measurement.date)}`} size="sm" onClick={() => void remove(r.measurement)}>
                            <Trash2 className="size-3.5" />
                          </IconButton>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            <div className="grid items-start gap-5 lg:grid-cols-2">
              <Card className="overflow-hidden pb-2">
                <h2 className="px-4 pt-4 font-display text-lg text-ink sm:px-5">Ganhos entre medidas</h2>
                <p className="px-4 text-[13px] text-ink-faint sm:px-5">Diferença em relação à medida anterior de cada grandeza.</p>
                {gainList.length ? (
                  <div className="relative mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label="Tabela de ganhos entre medidas (role para os lados)">
                    <table className="w-full min-w-[520px] text-[13px]">
                      <caption className="sr-only">Ganhos entre medidas</caption>
                      <thead className="bg-surface-2 text-left text-ink-soft">
                        <tr>
                          <th scope="col" className="px-3 py-2 font-semibold">
                            Até
                          </th>
                          <th scope="col" className="px-3 py-2 text-right font-semibold">
                            Dias
                          </th>
                          <th scope="col" className="px-3 py-2 text-right font-semibold">
                            Peso
                          </th>
                          <th scope="col" className="px-3 py-2 text-right font-semibold">
                            g/dia
                          </th>
                          <th scope="col" className="px-3 py-2 text-right font-semibold">
                            Compr.
                          </th>
                          <th scope="col" className="px-3 py-2 text-right font-semibold">
                            PC
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {[...gainList].reverse().map((g) => (
                          <tr key={g.to.measurement.id} className="border-t border-line" data-sensitive="text">
                            <td className="px-3 py-1.5 text-ink">{formatShortDate(g.to.measurement.date)}</td>
                            <td className="px-3 py-1.5 text-right text-ink-soft tabular-nums">{g.days}</td>
                            <td className="px-3 py-1.5 text-right text-ink tabular-nums">{g.weightG === null ? '—' : signed(g.weightG, 0, 'g')}</td>
                            <td className="px-3 py-1.5 text-right text-ink-soft tabular-nums">{g.weightGPerDay === null ? '—' : num(g.weightGPerDay, 1)}</td>
                            <td className="px-3 py-1.5 text-right text-ink tabular-nums">{signed(g.lengthCm, 1, 'cm')}</td>
                            <td className="px-3 py-1.5 text-right text-ink tabular-nums">{signed(g.headCm, 1, 'cm')}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="m-4 rounded-2xl bg-surface-2/60 p-4 text-center text-sm text-ink-faint">São necessárias pelo menos duas medidas.</p>
                )}
              </Card>
              <Card className="p-4 sm:p-5">
                <h2 className="flex items-center gap-2 font-display text-lg text-ink">
                  <Stethoscope className="size-4 text-ink-faint" /> Consultas
                </h2>
                {consultas.length ? (
                  <ol className="mt-3 space-y-3">
                    {consultas.map((r) => (
                      <li key={r.measurement.id} className="rounded-2xl border border-line px-3.5 py-2.5">
                        <p className="text-[13px] font-semibold text-ink">
                          {formatShortDate(r.measurement.date)}
                          {birthDate && r.ageDays !== null && r.ageDays >= 0 && (
                            <span className="font-normal text-ink-faint"> · {formatAgeShort(safeAgeAt(birthDate, r.measurement.date)!)}</span>
                          )}
                        </p>
                        <p className="text-[13px] text-ink-soft" data-sensitive="text">
                          {[r.measurement.professional, r.measurement.place].filter(Boolean).join(' · ')}
                        </p>
                        {r.measurement.notes && (
                          <p className="mt-1 text-[13px] text-ink" data-sensitive="text">
                            {r.measurement.notes}
                          </p>
                        )}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="mt-3 text-sm text-ink-faint">As consultas com profissional, local ou observações aparecem aqui.</p>
                )}
              </Card>
            </div>
          </>
        )}
      </div>
      <GrowthForm open={formOpen} onClose={() => setFormOpen(false)} initial={editing} birthDate={birthDate} />
    </div>
  );
}
