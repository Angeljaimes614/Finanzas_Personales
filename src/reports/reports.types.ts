/**
 * Estructura común que producen los buildXxx() y consumen los renderers.
 * Los renderers (PDF/XLSX/CSV) son agnósticos del tipo de reporte.
 */
export interface ReportData {
  title: string;
  subtitle: string;
  generatedAt: string;
  period: { from: string; to: string; label: string };
  user: { name: string | null; email: string | null };

  totals: {
    income: number;
    expense: number;
    investment: number;
    billPayment: number;
    netSavings: number;
    balance?: number;
  };

  categories: Array<{
    category: string;
    amount: number;
    count: number;
    percentage: number;
  }>;

  transactions: Array<{
    date: string;
    kind: string;
    amount: number;
    currency: string;
    category: string | null;
    merchant: string | null;
    description: string | null;
  }>;

  cashflow: Array<{
    date: string;
    income: number;
    expense: number;
  }>;

  /** Solo presente en reportes de comparativa */
  comparison?: {
    previous: { from: string; to: string; label: string };
    deltas: Array<{ category: string; current: number; previous: number; deltaPct: number }>;
  };

  insights?: Array<{ tone: string; text: string }>;
}
