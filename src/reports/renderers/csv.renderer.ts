import { ReportData } from '../reports.types';

/** Genera CSV de las transacciones del reporte. CSV no maneja secciones. */
export function renderCsv(report: ReportData): string {
  const lines: string[] = [];
  // Header con metadata como comentario CSV
  lines.push(`# ${report.title} — ${report.subtitle}`);
  lines.push(`# Generado: ${report.generatedAt}`);
  lines.push(`# Usuario: ${report.user.name ?? ''} (${report.user.email ?? ''})`);
  lines.push('');
  // Header de columnas
  lines.push('Fecha,Tipo,Monto,Moneda,Categoria,Comercio,Descripcion');
  for (const t of report.transactions) {
    lines.push([
      t.date,
      t.kind,
      t.amount.toFixed(2),
      t.currency,
      csvCell(t.category ?? ''),
      csvCell(t.merchant ?? ''),
      csvCell(t.description ?? ''),
    ].join(','));
  }
  return lines.join('\n');
}

function csvCell(s: string): string {
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}
