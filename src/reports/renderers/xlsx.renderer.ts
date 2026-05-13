import * as ExcelJS from 'exceljs';
import { ReportData } from '../reports.types';

/** Genera .xlsx con múltiples hojas: Resumen, Transacciones, Categorías, Cashflow. */
export async function renderXlsx(report: ReportData): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Finanzas IA';
  wb.created = new Date();

  // Hoja 1: Resumen
  const summary = wb.addWorksheet('Resumen');
  summary.columns = [{ width: 30 }, { width: 20 }];
  summary.addRow([report.title]).font = { bold: true, size: 16 };
  summary.addRow([report.subtitle]).font = { color: { argb: 'FF666666' } };
  summary.addRow(['']);
  summary.addRow(['Generado', report.generatedAt]);
  summary.addRow(['Usuario', report.user.name ?? '—']);
  summary.addRow(['Email', report.user.email ?? '—']);
  summary.addRow(['Período', report.period.label]);
  summary.addRow(['']);
  summary.addRow(['Totales', '']).font = { bold: true };
  summary.addRow(['Ingresos', report.totals.income]).getCell(2).numFmt = '$#,##0.00';
  summary.addRow(['Gastos', report.totals.expense]).getCell(2).numFmt = '$#,##0.00';
  summary.addRow(['Inversión', report.totals.investment]).getCell(2).numFmt = '$#,##0.00';
  summary.addRow(['Pagos de servicios', report.totals.billPayment]).getCell(2).numFmt = '$#,##0.00';
  summary.addRow(['Ahorro neto', report.totals.netSavings]).getCell(2).numFmt = '$#,##0.00';
  if (report.totals.balance != null) {
    summary.addRow(['Balance acumulado', report.totals.balance]).getCell(2).numFmt = '$#,##0.00';
  }

  // Hoja 2: Transacciones
  const tx = wb.addWorksheet('Transacciones');
  tx.columns = [
    { header: 'Fecha', key: 'date', width: 12 },
    { header: 'Tipo', key: 'kind', width: 14 },
    { header: 'Monto', key: 'amount', width: 12, style: { numFmt: '$#,##0.00' } },
    { header: 'Moneda', key: 'currency', width: 10 },
    { header: 'Categoría', key: 'category', width: 16 },
    { header: 'Comercio', key: 'merchant', width: 22 },
    { header: 'Descripción', key: 'description', width: 36 },
  ];
  tx.getRow(1).font = { bold: true };
  tx.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1A2236' } };
  tx.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  for (const t of report.transactions) {
    tx.addRow({
      date: t.date,
      kind: t.kind,
      amount: t.amount,
      currency: t.currency,
      category: t.category ?? '',
      merchant: t.merchant ?? '',
      description: t.description ?? '',
    });
  }

  // Hoja 3: Categorías
  const cats = wb.addWorksheet('Categorías');
  cats.columns = [
    { header: 'Categoría', key: 'category', width: 20 },
    { header: 'Monto', key: 'amount', width: 14, style: { numFmt: '$#,##0.00' } },
    { header: 'Movimientos', key: 'count', width: 14 },
    { header: '%', key: 'percentage', width: 8, style: { numFmt: '0.00"%"' } },
  ];
  cats.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  cats.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1A2236' } };
  for (const c of report.categories) {
    cats.addRow({ category: c.category, amount: c.amount, count: c.count, percentage: c.percentage });
  }

  // Hoja 4: Cashflow diario
  const cf = wb.addWorksheet('Cashflow');
  cf.columns = [
    { header: 'Fecha', key: 'date', width: 12 },
    { header: 'Ingresos', key: 'income', width: 14, style: { numFmt: '$#,##0.00' } },
    { header: 'Gastos', key: 'expense', width: 14, style: { numFmt: '$#,##0.00' } },
    { header: 'Neto', key: 'net', width: 14, style: { numFmt: '$#,##0.00' } },
  ];
  cf.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  cf.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1A2236' } };
  for (const d of report.cashflow) {
    cf.addRow({ date: d.date, income: d.income, expense: d.expense, net: d.income - d.expense });
  }

  // Hoja 5: Comparativa (si aplica)
  if (report.comparison) {
    const comp = wb.addWorksheet('Comparativa');
    comp.addRow([`${report.subtitle}`]).font = { bold: true, size: 14 };
    comp.addRow(['']);
    comp.columns = [
      { header: 'Categoría', key: 'category', width: 20 },
      { header: 'Anterior', key: 'previous', width: 14, style: { numFmt: '$#,##0.00' } },
      { header: 'Actual', key: 'current', width: 14, style: { numFmt: '$#,##0.00' } },
      { header: 'Delta %', key: 'deltaPct', width: 12, style: { numFmt: '+#,##0.00"%";-#,##0.00"%"' } },
    ];
    comp.getRow(3).font = { bold: true };
    for (const d of report.comparison.deltas) {
      comp.addRow({ category: d.category, previous: d.previous, current: d.current, deltaPct: d.deltaPct });
    }
  }

  const buffer = await wb.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
