/**
 * Exportação em PDF gerada no próprio navegador (jsPDF, carregado sob demanda).
 * Nada é enviado a servidores.
 */
import type { Category, MemoryEvent, Person } from '@/domain/schema';
import { eventAgeLabel, formatEventDate } from '@/domain/events';
import { formatLongDate, todayISO } from '@/lib/dates';

/** As fontes padrão do PDF usam WinAnsi: troca caracteres fora desse conjunto. */
export function pdfSafe(text: string): string {
  return text
    .replace(/≈/g, '~')
    .replace(/[✦✧★☆]/g, '*')
    .replace(/[\u{1F000}-\u{1FFFF}]/gu, '')
    .replace(/[^\u0020-\u00FF\n\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u20AC]/g, '');
}

const NAVY: [number, number, number] = [36, 59, 83];
const SOFT: [number, number, number] = [95, 111, 130];
const CREAM: [number, number, number] = [250, 248, 243];

export async function loadPdf() {
  const [{ jsPDF }, autoTable] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  return { jsPDF, autoTable: autoTable.default };
}

export interface EventsPdfOptions {
  title: string;
  childName: string;
  birthDate: string | null;
  events: MemoryEvent[];
  categories: Map<string, Category>;
  people: Map<string, Person>;
  filterSummary?: string;
  withDetails: boolean;
  hideSensitive: boolean;
}

export async function exportEventsPdf(opts: EventsPdfOptions): Promise<Blob> {
  const { jsPDF, autoTable } = await loadPdf();
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();

  // Capa
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, W, H, 'F');
  doc.setTextColor(...CREAM);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('UNIVERSO VICENTE', W / 2, 70, { align: 'center', charSpace: 1.5 });
  doc.setFont('times', 'normal');
  doc.setFontSize(30);
  doc.text(doc.splitTextToSize(pdfSafe(opts.title), W - 40), W / 2, 92, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.text(pdfSafe(opts.childName), W / 2, 118, { align: 'center' });
  doc.setFontSize(10);
  doc.text(`${opts.events.length} memórias · gerado em ${formatLongDate(todayISO())}`, W / 2, 128, { align: 'center' });
  if (opts.filterSummary) doc.text(doc.splitTextToSize(pdfSafe(`Filtros: ${opts.filterSummary}`), W - 50), W / 2, 138, { align: 'center' });
  doc.setFontSize(8);
  doc.text('Documento gerado localmente no seu dispositivo. Contém informações pessoais — guarde com cuidado.', W / 2, H - 20, { align: 'center' });

  // Tabela
  doc.addPage();
  doc.setTextColor(...NAVY);
  const rows = opts.events.map((e) => [
    pdfSafe(formatEventDate(e, 'short')),
    pdfSafe(opts.birthDate && e.date ? (eventAgeLabel(e, opts.birthDate) ?? '') : ''),
    pdfSafe(`${e.isFirstTime ? '* ' : ''}${e.title}`),
    pdfSafe(e.categories.map((c) => opts.categories.get(c)?.label ?? c).join(', ')),
    pdfSafe(e.people.map((p) => opts.people.get(p)?.name ?? p).join(', ')),
    pdfSafe(opts.hideSensitive ? '' : (e.location?.name ?? '')),
  ]);
  autoTable(doc, {
    head: [['Data', 'Idade', 'Memória', 'Categorias', 'Pessoas', 'Local']],
    body: rows,
    startY: 18,
    margin: { left: 12, right: 12, top: 16, bottom: 16 },
    styles: { font: 'helvetica', fontSize: 8, cellPadding: 1.8, textColor: NAVY, lineColor: [230, 225, 214], lineWidth: 0.1 },
    headStyles: { fillColor: NAVY, textColor: CREAM, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [250, 248, 243] },
    columnStyles: { 0: { cellWidth: 24 }, 1: { cellWidth: 22 }, 2: { cellWidth: 52 } },
    didDrawPage: () => {
      doc.setFontSize(7);
      doc.setTextColor(...SOFT);
      doc.text(pdfSafe(`${opts.title} — ${opts.childName}`), 12, 10);
      doc.text(String(doc.getNumberOfPages()), W - 12, H - 8, { align: 'right' });
    },
  });

  // Detalhes
  if (opts.withDetails) {
    doc.addPage();
    let y = 20;
    const ensure = (h: number) => {
      if (y + h > H - 18) {
        doc.addPage();
        y = 20;
      }
    };
    for (const e of opts.events) {
      ensure(24);
      doc.setFont('times', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(...NAVY);
      const titleLines = doc.splitTextToSize(pdfSafe(e.title), W - 24);
      doc.text(titleLines, 12, y);
      y += titleLines.length * 5.5;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...SOFT);
      doc.text(pdfSafe(`${formatEventDate(e)}${opts.birthDate && e.date ? ` · ${eventAgeLabel(e, opts.birthDate)}` : ''}`), 12, y);
      y += 5;
      doc.setTextColor(...NAVY);
      doc.setFontSize(9.5);
      const blocks: Array<[string, string]> = [
        ['', e.description || e.shortDescription],
        ['Relato original: ', e.originalReport],
        ['Palavras dos pais: ', e.parentNotes],
        ['Interpretação: ', e.developmentNotes],
      ];
      for (const [label, text] of blocks) {
        if (!text) continue;
        const lines = doc.splitTextToSize(pdfSafe(label + text), W - 24);
        ensure(lines.length * 4.4);
        doc.text(lines, 12, y);
        y += lines.length * 4.4 + 1.5;
      }
      y += 1;
      doc.setDrawColor(230, 225, 214);
      doc.line(12, y, W - 12, y);
      y += 8;
    }
  }
  return doc.output('blob');
}
