import { useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { Download, FileSpreadsheet, Table2, BarChart3 } from 'lucide-react';
import { Card } from '@/components/ui/primitives';
import { toast } from '@/stores/ui';
import { downloadBytes } from '@/services/backup';
import { cn } from '@/lib/cn';
import { useFilters } from '@/stores/filters';
import { countActiveFilters } from '@/lib/filters';
import { formatShortDate, todayISO } from '@/lib/dates';
import type { ChartTheme } from './chartTheme';

export interface TableData {
  columns: string[];
  rows: Array<Array<string | number>>;
}

function toCSV(t: TableData) {
  const esc = (v: string | number) => {
    const s = String(v);
    return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '\uFEFF' + [t.columns, ...t.rows].map((r) => r.map(esc).join(',')).join('\r\n');
}

const slug = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/**
 * Cartão de gráfico: título, descrição, legenda, e as ações "Ver tabela",
 * "PNG" e "CSV". A tabela é a alternativa acessível de todo gráfico.
 */
export function ChartCard({
  title,
  description,
  table,
  theme,
  children,
  legend,
  className,
  footer,
}: {
  title: string;
  description?: ReactNode;
  table: TableData;
  theme: ChartTheme;
  children: ReactNode;
  legend?: ReactNode;
  className?: string;
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [showTable, setShowTable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const activeFilters = useFilters((s) => countActiveFilters(s.filter));
  const empty = table.rows.length === 0;

  const exportPng = async () => {
    if (!ref.current) return;
    setBusy(true);
    try {
      const { toPng } = await import('html-to-image');
      // Mostra a legenda de exportação (data e filtros) só durante a captura.
      flushSync(() => setExporting(true));
      const node = ref.current;
      const PAD = 24;
      const url = await toPng(node, {
        pixelRatio: 2,
        backgroundColor: theme.surface,
        width: node.offsetWidth + PAD * 2,
        height: node.offsetHeight + PAD * 2,
        style: { padding: `${PAD}px`, boxSizing: 'border-box' },
        filter: (n) => !(n instanceof HTMLElement && n.dataset.exportIgnore === 'true'),
      });
      const bytes = Uint8Array.from(atob(url.split(',')[1]), (c) => c.charCodeAt(0));
      downloadBytes(bytes, `universo-vicente-${slug(title)}.png`, 'image/png');
    } catch (err) {
      toast({ kind: 'error', title: 'Não foi possível gerar a imagem', description: err instanceof Error ? err.message : String(err) });
    } finally {
      setExporting(false);
      setBusy(false);
    }
  };

  return (
    <Card className={cn('flex min-w-0 flex-col p-4 sm:p-5', className)}>
      <div ref={ref} className={cn('flex min-w-0 flex-col bg-surface', exporting ? 'flex-none' : 'flex-1')}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-display text-lg leading-snug text-ink">{title}</h3>
            {description && <p className="mt-0.5 text-[13px] text-ink-faint">{description}</p>}
          </div>
          <div className="flex shrink-0 items-center gap-0.5" data-export-ignore="true">
            <button
              type="button"
              onClick={() => setShowTable((v) => !v)}
              className="rounded-lg p-1.5 text-ink-faint hover:bg-surface-2 hover:text-ink"
              aria-pressed={showTable}
              aria-label={showTable ? `Ver gráfico: ${title}` : `Ver tabela: ${title}`}
              title={showTable ? 'Ver gráfico' : 'Ver tabela'}
            >
              {showTable ? <BarChart3 className="size-4" /> : <Table2 className="size-4" />}
            </button>
            <button
              type="button"
              onClick={() => void exportPng()}
              disabled={busy || empty}
              className="rounded-lg p-1.5 text-ink-faint hover:bg-surface-2 hover:text-ink disabled:opacity-40"
              aria-label={`Baixar imagem PNG: ${title}`}
              title="Baixar PNG"
            >
              <Download className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => downloadBytes(toCSV(table), `universo-vicente-${slug(title)}.csv`, 'text/csv;charset=utf-8')}
              disabled={empty}
              className="rounded-lg p-1.5 text-ink-faint hover:bg-surface-2 hover:text-ink disabled:opacity-40"
              aria-label={`Baixar dados CSV: ${title}`}
              title="Baixar CSV"
            >
              <FileSpreadsheet className="size-4" />
            </button>
          </div>
        </div>
        {legend && !showTable && <div className="mt-3">{legend}</div>}
        <div className="mt-3 min-w-0 flex-1">
          {empty ? (
            <p className="flex h-full min-h-32 items-center justify-center rounded-2xl bg-surface-2/60 px-4 text-center text-sm text-ink-faint">
              Nenhum registro no recorte atual.
            </p>
          ) : showTable ? (
            <div className="relative max-h-80 overflow-auto rounded-xl border border-line" tabIndex={0} role="region" aria-label={`Tabela: ${title}`}>
              <table className="w-full text-[13px]">
                <caption className="sr-only">{title}</caption>
                <thead className="sticky top-0 bg-surface-2 text-left text-ink-soft">
                  <tr>
                    {table.columns.map((c, i) => (
                      <th key={c} scope="col" className={cn('px-3 py-2 font-semibold', i > 0 && 'text-right')}>
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {table.rows.map((r, i) => (
                    <tr key={i} className="border-t border-line">
                      {r.map((v, j) => (
                        <td key={j} className={cn('px-3 py-1.5 text-ink', j > 0 && 'text-right tabular-nums')}>
                          {v}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            children
          )}
        </div>
        {footer && <div className="mt-3 text-xs text-ink-faint">{footer}</div>}
        {exporting && (
          <p className="mt-3 border-t border-line pt-2 text-[11px] text-ink-faint">
            Universo Vicente · exportado em {formatShortDate(todayISO())}
            {activeFilters ? ` · recorte com ${activeFilters} ${activeFilters === 1 ? 'filtro ativo' : 'filtros ativos'}` : ' · todas as memórias'}
          </p>
        )}
      </div>
    </Card>
  );
}

/** Legenda: chave com o formato da marca (retângulo para barras/áreas, linha para linhas). Clicar filtra. */
export function Legend({
  items,
  onSelect,
  active,
}: {
  items: Array<{ id: string; label: string; color: string; shape?: 'rect' | 'line' }>;
  onSelect?: (id: string) => void;
  active?: string[];
}) {
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1.5 text-[12.5px] text-ink-soft">
      {items.map((it) => {
        const on = !active?.length || active.includes(it.id);
        const content = (
          <>
            <span
              aria-hidden
              className={cn('inline-block shrink-0', it.shape === 'line' ? 'h-[2px] w-3.5 rounded-full' : 'size-2.5 rounded-[3px]')}
              style={{ backgroundColor: it.color }}
            />
            <span className={cn(!on && 'opacity-50')}>{it.label}</span>
          </>
        );
        return (
          <li key={it.id}>
            {onSelect && it.id !== '__outras' ? (
              <button
                type="button"
                onClick={() => onSelect(it.id)}
                className="inline-flex items-center gap-1.5 rounded-md hover:text-ink"
                aria-pressed={active?.includes(it.id) ?? false}
                title="Filtrar por esta categoria"
              >
                {content}
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5">{content}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Conteúdo de tooltip: valor em destaque, nome em segundo plano, chave em linha. */
export function TooltipBox({ title, rows, hint }: { title: string; rows: Array<{ label: string; value: string | number; color?: string }>; hint?: string }) {
  return (
    <div className="pointer-events-none min-w-36 rounded-xl border border-line bg-surface px-3 py-2 text-[12.5px] shadow-lift">
      <p className="mb-1 text-[11.5px] font-semibold text-ink-faint">{title}</p>
      <ul className="space-y-0.5">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center gap-2">
            {r.color && <span aria-hidden className="h-[2px] w-3 shrink-0 rounded-full" style={{ backgroundColor: r.color }} />}
            <strong className="font-semibold text-ink tabular-nums">{r.value}</strong>
            <span className="text-ink-soft">{r.label}</span>
          </li>
        ))}
      </ul>
      {hint && <p className="mt-1.5 text-[11px] text-ink-faint">{hint}</p>}
    </div>
  );
}
