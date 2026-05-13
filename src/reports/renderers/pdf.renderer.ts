import PDFDocument from 'pdfkit';
import { ReportData } from '../reports.types';

const COLORS = {
  text: '#0f172a',
  muted: '#64748b',
  accent: '#00a884',
  positive: '#16a34a',
  negative: '#dc2626',
  border: '#e2e8f0',
  surface: '#f8fafc',
};

/** Genera el PDF como Buffer. Layout limpio tipo reporte fintech. */
export function renderPdf(report: ReportData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48, bufferPages: true });
    const chunks: Buffer[] = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    drawHeader(doc, report);
    drawTotals(doc, report);
    drawCategories(doc, report);
    drawTransactions(doc, report);
    if (report.comparison) drawComparison(doc, report);
    drawFooter(doc, report);

    doc.end();
  });
}

function drawHeader(doc: PDFKit.PDFDocument, report: ReportData) {
  doc
    .fillColor(COLORS.accent).fontSize(22).font('Helvetica-Bold')
    .text('Finanzas IA', { continued: false });
  doc.moveDown(0.2);
  doc.fillColor(COLORS.text).fontSize(16).font('Helvetica-Bold').text(report.title);
  doc.fillColor(COLORS.muted).fontSize(11).font('Helvetica').text(report.subtitle);
  doc.moveDown(0.5);

  doc.fontSize(9).fillColor(COLORS.muted);
  if (report.user.name) doc.text(`Usuario: ${report.user.name}`);
  if (report.user.email) doc.text(`Email: ${report.user.email}`);
  doc.text(`Generado: ${new Date(report.generatedAt).toLocaleString('es')}`);
  doc.moveDown(0.6);

  // Línea separadora
  doc.strokeColor(COLORS.border).lineWidth(0.5)
    .moveTo(doc.x, doc.y).lineTo(doc.page.width - doc.page.margins.right, doc.y).stroke();
  doc.moveDown(0.8);
}

function drawTotals(doc: PDFKit.PDFDocument, report: ReportData) {
  section(doc, 'Resumen del período');

  const items = [
    { label: 'Ingresos',          value: report.totals.income,       color: COLORS.positive },
    { label: 'Gastos',            value: report.totals.expense,      color: COLORS.negative },
    { label: 'Inversión',         value: report.totals.investment,   color: COLORS.text },
    { label: 'Pagos servicios',   value: report.totals.billPayment,  color: COLORS.text },
    { label: 'Ahorro neto',       value: report.totals.netSavings,   color: COLORS.accent },
  ];
  if (report.totals.balance != null) {
    items.push({ label: 'Balance acumulado', value: report.totals.balance, color: COLORS.text });
  }

  doc.fontSize(10).font('Helvetica');
  for (const it of items) {
    doc.fillColor(COLORS.muted).text(it.label, { continued: true });
    doc.fillColor(it.color).font('Helvetica-Bold').text(`   ${fmt(it.value)}`);
    doc.font('Helvetica');
  }
  doc.moveDown(0.6);
}

function drawCategories(doc: PDFKit.PDFDocument, report: ReportData) {
  if (report.categories.length === 0) return;
  section(doc, 'Gastos por categoría');

  doc.fontSize(9).font('Helvetica-Bold').fillColor(COLORS.muted);
  const colX = doc.x;
  const w = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  doc.text('Categoría', colX, doc.y, { width: w * 0.4, continued: true });
  doc.text('Movimientos', colX + w * 0.4, doc.y, { width: w * 0.2, continued: true });
  doc.text('Monto', colX + w * 0.6, doc.y, { width: w * 0.25, continued: true });
  doc.text('%', { width: w * 0.15, align: 'right' });
  doc.moveDown(0.3);

  doc.font('Helvetica').fillColor(COLORS.text);
  for (const c of report.categories) {
    doc.text(c.category, { width: w * 0.4, continued: true });
    doc.text(String(c.count), { width: w * 0.2, continued: true });
    doc.text(fmt(c.amount), { width: w * 0.25, continued: true });
    doc.text(`${c.percentage.toFixed(1)}%`, { width: w * 0.15, align: 'right' });
  }
  doc.moveDown(0.6);
}

function drawTransactions(doc: PDFKit.PDFDocument, report: ReportData) {
  if (report.transactions.length === 0) return;
  section(doc, `Transacciones (${report.transactions.length})`);

  const cols = [
    { label: 'Fecha',     w: 0.13 },
    { label: 'Tipo',      w: 0.15 },
    { label: 'Monto',     w: 0.13 },
    { label: 'Categoría', w: 0.17 },
    { label: 'Comercio',  w: 0.20 },
    { label: 'Descripción', w: 0.22 },
  ];
  const totalW = doc.page.width - doc.page.margins.left - doc.page.margins.right;

  doc.fontSize(8.5).font('Helvetica-Bold').fillColor(COLORS.muted);
  let x = doc.x;
  for (const c of cols) {
    doc.text(c.label, x, doc.y, { width: totalW * c.w, continued: c !== cols[cols.length - 1] });
    x += totalW * c.w;
  }
  doc.moveDown(0.3);

  doc.font('Helvetica').fillColor(COLORS.text).fontSize(8);
  const maxRows = 40; // máximo a renderizar, sino el PDF crece feo
  const list = report.transactions.slice(0, maxRows);
  for (const t of list) {
    if (doc.y > doc.page.height - 80) {
      doc.addPage();
    }
    let cx = doc.page.margins.left;
    const values = [
      t.date,
      t.kind,
      fmt(t.amount),
      t.category ?? '',
      t.merchant ?? '',
      t.description ?? '',
    ];
    for (let i = 0; i < cols.length; i++) {
      doc.text(values[i], cx, doc.y, { width: totalW * cols[i].w, continued: i < cols.length - 1, ellipsis: true });
      cx += totalW * cols[i].w;
    }
  }
  if (report.transactions.length > maxRows) {
    doc.fillColor(COLORS.muted).fontSize(8).text(
      `… y ${report.transactions.length - maxRows} transacciones más. Exporta a Excel para ver todas.`,
      { align: 'center' },
    );
  }
  doc.moveDown(0.6);
}

function drawComparison(doc: PDFKit.PDFDocument, report: ReportData) {
  if (!report.comparison) return;
  if (doc.y > doc.page.height - 200) doc.addPage();
  section(doc, 'Comparativa');

  doc.fontSize(9).font('Helvetica-Bold').fillColor(COLORS.muted);
  const w = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  doc.text('Categoría', { width: w * 0.35, continued: true });
  doc.text('Anterior', { width: w * 0.2, continued: true });
  doc.text('Actual', { width: w * 0.2, continued: true });
  doc.text('Δ', { width: w * 0.25, align: 'right' });
  doc.moveDown(0.3);

  doc.font('Helvetica').fontSize(9);
  for (const d of report.comparison.deltas.slice(0, 20)) {
    if (doc.y > doc.page.height - 80) doc.addPage();
    const color = d.deltaPct > 0 ? COLORS.negative : COLORS.positive;
    doc.fillColor(COLORS.text).text(d.category, { width: w * 0.35, continued: true });
    doc.text(fmt(d.previous), { width: w * 0.2, continued: true });
    doc.text(fmt(d.current), { width: w * 0.2, continued: true });
    doc.fillColor(color).text(`${d.deltaPct >= 0 ? '+' : ''}${d.deltaPct.toFixed(1)}%`, { width: w * 0.25, align: 'right' });
  }
}

function drawFooter(doc: PDFKit.PDFDocument, report: ReportData) {
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc.fontSize(8).fillColor(COLORS.muted).font('Helvetica');
    doc.text(
      `Página ${i - range.start + 1} de ${range.count}  ·  Finanzas IA  ·  ${new Date(report.generatedAt).toISOString().slice(0, 10)}`,
      doc.page.margins.left,
      doc.page.height - 30,
      { align: 'center', width: doc.page.width - doc.page.margins.left - doc.page.margins.right },
    );
  }
}

function section(doc: PDFKit.PDFDocument, title: string) {
  doc.moveDown(0.5);
  doc.fontSize(13).font('Helvetica-Bold').fillColor(COLORS.accent).text(title);
  doc.moveDown(0.2);
  doc.fontSize(10).fillColor(COLORS.text).font('Helvetica');
}

function fmt(n: number): string {
  const sign = n < 0 ? '-' : '';
  return sign + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
