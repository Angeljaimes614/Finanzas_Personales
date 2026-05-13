import { Injectable } from '@nestjs/common';
import { TransactionKind } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AnalyticsService } from '../analytics/analytics.service';
import { ReportData } from './reports.types';

const MONTH_NAMES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly analytics: AnalyticsService,
  ) {}

  async buildMonthly(userId: string, year: number, month: number): Promise<ReportData> {
    const from = new Date(year, month - 1, 1);
    const to = new Date(year, month, 1);
    const label = `${MONTH_NAMES[month - 1]} ${year}`;
    return this.buildPeriod(userId, from, to, {
      title: 'Reporte Mensual',
      subtitle: label,
      label,
    });
  }

  async buildYearly(userId: string, year: number): Promise<ReportData> {
    const from = new Date(year, 0, 1);
    const to = new Date(year + 1, 0, 1);
    const label = `Año ${year}`;
    return this.buildPeriod(userId, from, to, {
      title: 'Reporte Anual',
      subtitle: label,
      label,
    });
  }

  async buildComparison(
    userId: string,
    fromYear: number, fromMonth: number,
    toYear: number, toMonth: number,
  ): Promise<ReportData> {
    const curFrom = new Date(toYear, toMonth - 1, 1);
    const curTo = new Date(toYear, toMonth, 1);
    const prevFrom = new Date(fromYear, fromMonth - 1, 1);
    const prevTo = new Date(fromYear, fromMonth, 1);
    const curLabel = `${MONTH_NAMES[toMonth - 1]} ${toYear}`;
    const prevLabel = `${MONTH_NAMES[fromMonth - 1]} ${fromYear}`;

    const [current, previous] = await Promise.all([
      this.buildPeriod(userId, curFrom, curTo, {
        title: 'Comparativa', subtitle: `${prevLabel} vs ${curLabel}`, label: curLabel,
      }),
      this.buildPeriod(userId, prevFrom, prevTo, {
        title: 'Comparativa anterior', subtitle: prevLabel, label: prevLabel,
      }),
    ]);

    const allCats = new Set<string>([
      ...current.categories.map((c) => c.category),
      ...previous.categories.map((c) => c.category),
    ]);
    const prevByCat = new Map(previous.categories.map((c) => [c.category, c.amount]));
    const curByCat = new Map(current.categories.map((c) => [c.category, c.amount]));

    current.comparison = {
      previous: { from: prevFrom.toISOString(), to: prevTo.toISOString(), label: prevLabel },
      deltas: Array.from(allCats)
        .map((category) => {
          const cur = curByCat.get(category) ?? 0;
          const prv = prevByCat.get(category) ?? 0;
          const deltaPct = prv > 0 ? round2((cur - prv) / prv * 100) : (cur > 0 ? 100 : 0);
          return { category, current: cur, previous: prv, deltaPct };
        })
        .sort((a, b) => Math.abs(b.current - b.previous) - Math.abs(a.current - a.previous)),
    };
    current.subtitle = `${prevLabel} vs ${curLabel}`;

    return current;
  }

  /** Para exportación cruda de transacciones (CSV/Excel) */
  async buildTransactionsExport(userId: string, fromIso?: string, toIso?: string): Promise<ReportData> {
    const from = fromIso ? new Date(fromIso) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const to = toIso ? new Date(toIso) : new Date();
    const label = `${from.toISOString().slice(0, 10)} → ${to.toISOString().slice(0, 10)}`;
    return this.buildPeriod(userId, from, to, {
      title: 'Exportación de Transacciones',
      subtitle: label,
      label,
    });
  }

  // ---------- core builder ----------

  private async buildPeriod(
    userId: string, from: Date, to: Date,
    meta: { title: string; subtitle: string; label: string },
  ): Promise<ReportData> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { name: true, email: true },
    });

    const [summary, byCat, transactions] = await Promise.all([
      this.analytics.summary(userId, from.toISOString(), to.toISOString()),
      this.analytics.byCategory(userId, TransactionKind.EXPENSE, from.toISOString(), to.toISOString()),
      this.prisma.transaction.findMany({
        where: { userId, occurredAt: { gte: from, lt: to } },
        orderBy: { occurredAt: 'desc' },
      }),
    ]);

    return {
      title: meta.title,
      subtitle: meta.subtitle,
      generatedAt: new Date().toISOString(),
      period: { from: from.toISOString(), to: to.toISOString(), label: meta.label },
      user: user ?? { name: null, email: null },
      totals: {
        income: summary.totals.income,
        expense: summary.totals.expense,
        investment: summary.totals.investment,
        billPayment: summary.totals.billPayment,
        netSavings: summary.totals.netSavings,
        balance: summary.totals.balance,
      },
      categories: byCat.categories.map((c) => ({
        category: c.category,
        amount: c.amount,
        count: c.count,
        percentage: (c as any).percentage ?? 0,
      })),
      transactions: transactions.map((t) => ({
        date: t.occurredAt.toISOString().slice(0, 10),
        kind: t.kind,
        amount: Number(t.amount),
        currency: t.currency,
        category: t.category,
        merchant: t.merchant,
        description: t.description,
      })),
      cashflow: summary.cashflow,
    };
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
