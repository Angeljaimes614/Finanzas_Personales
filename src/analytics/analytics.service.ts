import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, TransactionKind } from '@prisma/client';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { PrismaService } from '../prisma/prisma.service';
import { GeminiService } from '../gemini/gemini.service';

type DateRange = { from: Date; to: Date };

@Injectable()
export class AnalyticsService {
  private readonly defaultUserId: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly gemini: GeminiService,
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
    config: ConfigService,
  ) {
    this.defaultUserId = config.get<string>(
      'DEV_DEFAULT_USER_ID',
      '00000000-0000-0000-0000-000000000001',
    );
  }

  resolveUser(userId?: string) {
    return userId ?? this.defaultUserId;
  }

  /** Mes calendario actual: [día 1 00:00, día 1 del mes siguiente 00:00) */
  currentMonthRange(now = new Date()): DateRange {
    const from = new Date(now.getFullYear(), now.getMonth(), 1);
    const to = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    return { from, to };
  }

  previousMonthRange(now = new Date()): DateRange {
    const from = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const to = new Date(now.getFullYear(), now.getMonth(), 1);
    return { from, to };
  }

  parseRange(from?: string, to?: string, fallback?: DateRange): DateRange {
    const range = fallback ?? this.currentMonthRange();
    if (from) range.from = new Date(from);
    if (to) range.to = new Date(to);
    return range;
  }

  // ------------ SUMMARY ------------

  /** Construye el filtro base: si hay groupId, filtra por grupo; si no, por usuario. */
  private scopeWhere(userId: string, groupId?: string): Prisma.TransactionWhereInput {
    return groupId ? { groupId } : { userId };
  }

  async summary(userId: string, from?: string, to?: string, groupId?: string) {
    const range = this.parseRange(from, to);
    const where = {
      ...this.scopeWhere(userId, groupId),
      occurredAt: { gte: range.from, lt: range.to },
    } satisfies Prisma.TransactionWhereInput;

    const grouped = await this.prisma.transaction.groupBy({
      by: ['kind'],
      where,
      _sum: { amount: true },
    });

    const totals = {
      income: 0,
      expense: 0,
      investment: 0,
      billPayment: 0,
    };
    for (const g of grouped) {
      const amount = Number(g._sum.amount ?? 0);
      if (g.kind === TransactionKind.INCOME) totals.income = amount;
      if (g.kind === TransactionKind.EXPENSE) totals.expense = amount;
      if (g.kind === TransactionKind.INVESTMENT) totals.investment = amount;
      if (g.kind === TransactionKind.BILL_PAYMENT) totals.billPayment = amount;
    }

    // Balance acumulado de TODA la historia (mismo scope).
    const lifetime = await this.prisma.transaction.groupBy({
      by: ['kind'],
      where: this.scopeWhere(userId, groupId),
      _sum: { amount: true },
    });
    let balance = 0;
    for (const g of lifetime) {
      const amount = Number(g._sum.amount ?? 0);
      if (g.kind === TransactionKind.INCOME) balance += amount;
      else balance -= amount; // gastos, inversiones, bills restan
    }

    const netSavings = totals.income - totals.expense - totals.billPayment - totals.investment;
    const cashflow = await this.cashflowDaily(userId, range, groupId);

    return {
      period: { from: range.from.toISOString(), to: range.to.toISOString() },
      totals: {
        income: round2(totals.income),
        expense: round2(totals.expense),
        investment: round2(totals.investment),
        billPayment: round2(totals.billPayment),
        netSavings: round2(netSavings),
        balance: round2(balance),
      },
      cashflow,
    };
  }

  private async cashflowDaily(userId: string, range: DateRange, groupId?: string) {
    const rows = groupId
      ? await this.prisma.$queryRaw<Array<{ day: Date; kind: TransactionKind; total: string }>>`
          SELECT DATE_TRUNC('day', "occurredAt") AS day, kind, SUM(amount)::text AS total
          FROM "Transaction"
          WHERE "groupId" = ${groupId}::uuid
            AND "occurredAt" >= ${range.from}
            AND "occurredAt" < ${range.to}
          GROUP BY day, kind ORDER BY day ASC
        `
      : await this.prisma.$queryRaw<Array<{ day: Date; kind: TransactionKind; total: string }>>`
          SELECT DATE_TRUNC('day', "occurredAt") AS day, kind, SUM(amount)::text AS total
          FROM "Transaction"
          WHERE "userId" = ${userId}::uuid
            AND "occurredAt" >= ${range.from}
            AND "occurredAt" < ${range.to}
          GROUP BY day, kind ORDER BY day ASC
        `;

    const byDay = new Map<string, { date: string; income: number; expense: number }>();
    for (const r of rows) {
      const date = r.day.toISOString().slice(0, 10);
      const slot = byDay.get(date) ?? { date, income: 0, expense: 0 };
      const amount = Number(r.total);
      if (r.kind === TransactionKind.INCOME) slot.income += amount;
      else slot.expense += amount;
      byDay.set(date, slot);
    }
    return Array.from(byDay.values()).map((d) => ({
      date: d.date,
      income: round2(d.income),
      expense: round2(d.expense),
    }));
  }

  // ------------ BY CATEGORY ------------

  async byCategory(
    userId: string,
    kind: TransactionKind = TransactionKind.EXPENSE,
    from?: string,
    to?: string,
    groupId?: string,
  ) {
    const range = this.parseRange(from, to);
    const grouped = await this.prisma.transaction.groupBy({
      by: ['category'],
      where: {
        ...this.scopeWhere(userId, groupId),
        kind,
        occurredAt: { gte: range.from, lt: range.to },
      },
      _sum: { amount: true },
      _count: { _all: true },
    });

    const items = grouped
      .map((g) => ({
        category: g.category ?? 'sin categoría',
        amount: round2(Number(g._sum.amount ?? 0)),
        count: g._count._all,
      }))
      .sort((a, b) => b.amount - a.amount);

    const total = round2(items.reduce((s, i) => s + i.amount, 0));
    for (const i of items) {
      (i as any).percentage = total > 0 ? round2((i.amount / total) * 100) : 0;
    }

    return {
      period: { from: range.from.toISOString(), to: range.to.toISOString() },
      kind,
      total,
      categories: items,
    };
  }

  // ------------ TREND ------------

  async trend(userId: string, months = 6) {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth() - (months - 1), 1);

    const rows = await this.prisma.$queryRaw<
      Array<{ month: Date; kind: TransactionKind; total: string }>
    >`
      SELECT
        DATE_TRUNC('month', "occurredAt") AS month,
        kind,
        SUM(amount)::text AS total
      FROM "Transaction"
      WHERE "userId" = ${userId}::uuid
        AND "occurredAt" >= ${start}
      GROUP BY month, kind
      ORDER BY month ASC
    `;

    const byMonth = new Map<string, { month: string; income: number; expense: number; investment: number; billPayment: number }>();
    for (let i = 0; i < months; i++) {
      const d = new Date(start.getFullYear(), start.getMonth() + i, 1);
      const key = d.toISOString().slice(0, 7);
      byMonth.set(key, { month: key, income: 0, expense: 0, investment: 0, billPayment: 0 });
    }
    for (const r of rows) {
      const key = r.month.toISOString().slice(0, 7);
      const slot = byMonth.get(key);
      if (!slot) continue;
      const amount = Number(r.total);
      if (r.kind === TransactionKind.INCOME) slot.income = round2(amount);
      else if (r.kind === TransactionKind.EXPENSE) slot.expense = round2(amount);
      else if (r.kind === TransactionKind.INVESTMENT) slot.investment = round2(amount);
      else if (r.kind === TransactionKind.BILL_PAYMENT) slot.billPayment = round2(amount);
    }

    return { months: Array.from(byMonth.values()) };
  }

  // ------------ HEATMAP ------------

  async heatmap(userId: string, days = 90, kind: TransactionKind = TransactionKind.EXPENSE) {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days + 1);

    const rows = await this.prisma.$queryRaw<Array<{ day: Date; total: string }>>`
      SELECT
        DATE_TRUNC('day', "occurredAt") AS day,
        SUM(amount)::text AS total
      FROM "Transaction"
      WHERE "userId" = ${userId}::uuid
        AND kind = ${kind}::"TransactionKind"
        AND "occurredAt" >= ${start}
      GROUP BY day
      ORDER BY day ASC
    `;

    const byDay = new Map<string, number>();
    for (const r of rows) byDay.set(r.day.toISOString().slice(0, 10), round2(Number(r.total)));

    const result: Array<{ date: string; amount: number }> = [];
    for (let i = 0; i < days; i++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const key = d.toISOString().slice(0, 10);
      result.push({ date: key, amount: byDay.get(key) ?? 0 });
    }
    return { days: result, kind };
  }

  // ------------ COMPARISON ------------

  async comparison(userId: string) {
    const cur = this.currentMonthRange();
    const prev = this.previousMonthRange();

    const [current, previous] = await Promise.all([
      this.byCategory(userId, TransactionKind.EXPENSE, cur.from.toISOString(), cur.to.toISOString()),
      this.byCategory(userId, TransactionKind.EXPENSE, prev.from.toISOString(), prev.to.toISOString()),
    ]);

    const prevByCat = new Map(previous.categories.map((c) => [c.category, c.amount]));
    const curByCat = new Map(current.categories.map((c) => [c.category, c.amount]));
    const allCats = new Set([...prevByCat.keys(), ...curByCat.keys()]);

    const deltas = Array.from(allCats).map((category) => {
      const curAmount = curByCat.get(category) ?? 0;
      const prevAmount = prevByCat.get(category) ?? 0;
      const diff = curAmount - prevAmount;
      const deltaPct = prevAmount > 0 ? round2((diff / prevAmount) * 100) : (curAmount > 0 ? 100 : 0);
      return { category, current: curAmount, previous: prevAmount, diff: round2(diff), deltaPct };
    }).sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));

    return { current, previous, deltas };
  }

  // ------------ INSIGHTS ------------

  async insights(userId: string) {
    const cacheKey = `analytics:insights:${userId}`;
    const cached = await this.cache.get<any>(cacheKey);
    if (cached) return { ...cached, fromCache: true };

    const cur = this.currentMonthRange();
    const prev = this.previousMonthRange();

    const [summaryThis, summaryPrev, byCat, comp] = await Promise.all([
      this.summary(userId, cur.from.toISOString(), cur.to.toISOString()),
      this.summary(userId, prev.from.toISOString(), prev.to.toISOString()),
      this.byCategory(userId, TransactionKind.EXPENSE, cur.from.toISOString(), cur.to.toISOString()),
      this.comparison(userId),
    ]);

    // Día con más gasto del mes
    const peakDay = summaryThis.cashflow
      .slice()
      .sort((a, b) => b.expense - a.expense)[0] ?? null;

    const stats = {
      monthLabel: cur.from.toISOString().slice(0, 7),
      thisMonth: summaryThis.totals,
      previousMonth: summaryPrev.totals,
      topExpenseCategories: byCat.categories.slice(0, 5),
      biggestDeltas: comp.deltas.slice(0, 5),
      peakExpenseDay: peakDay,
    };

    const text = await this.gemini.generateInsights(stats);
    const result = { generatedAt: new Date().toISOString(), stats, insights: text };
    await this.cache.set(cacheKey, result, 5 * 60_000); // 5 min
    return result;
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
