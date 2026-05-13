import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TransactionKind } from '@prisma/client';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { PrismaService } from '../prisma/prisma.service';
import { GeminiService } from '../gemini/gemini.service';

type DateRange = { from: Date; to: Date };

@Injectable()
export class AdvisorService {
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

  /** Wrapper que cachea el resultado de un cómputo costoso por (userId, slug). TTL en ms. */
  private async cached<T>(userId: string, slug: string, ttlMs: number, compute: () => Promise<T>): Promise<T> {
    const key = `advisor:${slug}:${userId}`;
    const hit = await this.cache.get<T>(key);
    if (hit) return { ...(hit as object), fromCache: true } as unknown as T;
    const value = await compute();
    await this.cache.set(key, value, ttlMs);
    return value;
  }

  resolveUser(userId?: string) {
    return userId ?? this.defaultUserId;
  }

  /** Semana actual (lunes 00:00 → próximo lunes 00:00) */
  currentWeekRange(now = new Date()): DateRange {
    const day = now.getDay(); // 0 dom..6 sáb
    const diffToMonday = (day + 6) % 7;
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - diffToMonday);
    const nextMonday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 7);
    return { from: monday, to: nextMonday };
  }

  previousWeekRange(now = new Date()): DateRange {
    const cur = this.currentWeekRange(now);
    return {
      from: new Date(cur.from.getTime() - 7 * 86400000),
      to: new Date(cur.from.getTime()),
    };
  }

  currentMonthRange(now = new Date()): DateRange {
    const from = new Date(now.getFullYear(), now.getMonth(), 1);
    const to = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    return { from, to };
  }

  previousMonthRange(now = new Date()): DateRange {
    return {
      from: new Date(now.getFullYear(), now.getMonth() - 1, 1),
      to: new Date(now.getFullYear(), now.getMonth(), 1),
    };
  }

  private async aggregateByCategory(userId: string, range: DateRange, kind: TransactionKind) {
    const grouped = await this.prisma.transaction.groupBy({
      by: ['category'],
      where: { userId, kind, occurredAt: { gte: range.from, lt: range.to } },
      _sum: { amount: true },
      _count: { _all: true },
    });
    return grouped
      .map((g) => ({
        category: g.category ?? 'sin categoría',
        amount: round2(Number(g._sum.amount ?? 0)),
        count: g._count._all,
      }))
      .sort((a, b) => b.amount - a.amount);
  }

  private async totalByKind(userId: string, range: DateRange) {
    const rows = await this.prisma.transaction.groupBy({
      by: ['kind'],
      where: { userId, occurredAt: { gte: range.from, lt: range.to } },
      _sum: { amount: true },
    });
    const out = { income: 0, expense: 0, investment: 0, billPayment: 0 };
    for (const r of rows) {
      const amount = Number(r._sum.amount ?? 0);
      if (r.kind === TransactionKind.INCOME) out.income = amount;
      else if (r.kind === TransactionKind.EXPENSE) out.expense = amount;
      else if (r.kind === TransactionKind.INVESTMENT) out.investment = amount;
      else if (r.kind === TransactionKind.BILL_PAYMENT) out.billPayment = amount;
    }
    return out;
  }

  // ---------- WEEKLY ----------

  async weekly(userId: string) {
    return this.cached(userId, 'weekly', 5 * 60_000, () => this.weeklyImpl(userId));
  }

  private async weeklyImpl(userId: string) {
    const cur = this.currentWeekRange();
    const prev = this.previousWeekRange();

    const [totalsCur, totalsPrev, byCatCur, byCatPrev] = await Promise.all([
      this.totalByKind(userId, cur),
      this.totalByKind(userId, prev),
      this.aggregateByCategory(userId, cur, TransactionKind.EXPENSE),
      this.aggregateByCategory(userId, prev, TransactionKind.EXPENSE),
    ]);

    const stats = {
      currentWeek: { from: cur.from.toISOString(), to: cur.to.toISOString(), totals: round2obj(totalsCur), topCategories: byCatCur.slice(0, 5) },
      previousWeek: { from: prev.from.toISOString(), to: prev.to.toISOString(), totals: round2obj(totalsPrev), topCategories: byCatPrev.slice(0, 5) },
    };

    const report = await this.gemini.generateWeeklyReport(stats);
    return { generatedAt: new Date().toISOString(), stats, report };
  }

  // ---------- MONTHLY ----------

  async monthly(userId: string) {
    return this.cached(userId, 'monthly', 5 * 60_000, () => this.monthlyImpl(userId));
  }

  private async monthlyImpl(userId: string) {
    const cur = this.currentMonthRange();
    const prev = this.previousMonthRange();

    const [totalsCur, totalsPrev, byCatCur, byCatPrev] = await Promise.all([
      this.totalByKind(userId, cur),
      this.totalByKind(userId, prev),
      this.aggregateByCategory(userId, cur, TransactionKind.EXPENSE),
      this.aggregateByCategory(userId, prev, TransactionKind.EXPENSE),
    ]);

    const stats = {
      currentMonth: {
        from: cur.from.toISOString(),
        to: cur.to.toISOString(),
        totals: round2obj(totalsCur),
        topCategories: byCatCur.slice(0, 6),
        netSavings: round2(totalsCur.income - totalsCur.expense - totalsCur.billPayment - totalsCur.investment),
      },
      previousMonth: {
        from: prev.from.toISOString(),
        to: prev.to.toISOString(),
        totals: round2obj(totalsPrev),
        topCategories: byCatPrev.slice(0, 6),
        netSavings: round2(totalsPrev.income - totalsPrev.expense - totalsPrev.billPayment - totalsPrev.investment),
      },
    };

    const report = await this.gemini.generateMonthlyReport(stats);
    return { generatedAt: new Date().toISOString(), stats, report };
  }

  // ---------- PATTERNS ----------

  async patterns(userId: string) {
    return this.cached(userId, 'patterns', 5 * 60_000, () => this.patternsImpl(userId));
  }

  private async patternsImpl(userId: string) {
    // 1) Gasto por día de la semana (últimos 90 días)
    const rows = await this.prisma.$queryRaw<
      Array<{ dow: number; total: string; count: bigint }>
    >`
      SELECT
        EXTRACT(DOW FROM "occurredAt")::int AS dow,
        SUM(amount)::text AS total,
        COUNT(*)::bigint AS count
      FROM "Transaction"
      WHERE "userId" = ${userId}::uuid
        AND kind = 'EXPENSE'::"TransactionKind"
        AND "occurredAt" >= NOW() - INTERVAL '90 days'
      GROUP BY dow
      ORDER BY dow
    `;
    const dowNames = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    const byDow = dowNames.map((name, i) => {
      const r = rows.find((x) => x.dow === i);
      return {
        day: name,
        amount: r ? round2(Number(r.total)) : 0,
        count: r ? Number(r.count) : 0,
      };
    });

    // 2) Top comercios (frecuencia + monto)
    const merchants = await this.prisma.transaction.groupBy({
      by: ['merchant'],
      where: {
        userId,
        kind: TransactionKind.EXPENSE,
        merchant: { not: null },
        occurredAt: { gte: new Date(Date.now() - 90 * 86400000) },
      },
      _sum: { amount: true },
      _count: { _all: true },
    });
    const topMerchants = merchants
      .map((m) => ({
        merchant: m.merchant ?? 'desconocido',
        amount: round2(Number(m._sum.amount ?? 0)),
        count: m._count._all,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    // 3) Promedio diario (últimos 30 días)
    const last30 = await this.prisma.transaction.aggregate({
      _sum: { amount: true },
      where: {
        userId,
        kind: TransactionKind.EXPENSE,
        occurredAt: { gte: new Date(Date.now() - 30 * 86400000) },
      },
    });
    const dailyAvg = round2(Number(last30._sum.amount ?? 0) / 30);

    const stats = { byDayOfWeek: byDow, topMerchants, dailyAvgLast30Days: dailyAvg };
    const report = await this.gemini.detectPatterns(stats);
    return { generatedAt: new Date().toISOString(), stats, report };
  }

  // ---------- FORECAST ----------

  async forecast(userId: string) {
    return this.cached(userId, 'forecast', 5 * 60_000, () => this.forecastImpl(userId));
  }

  private async forecastImpl(userId: string) {
    const now = new Date();
    const cur = this.currentMonthRange(now);
    const totalsSoFar = await this.totalByKind(userId, { from: cur.from, to: now });

    const dayOfMonth = now.getDate();
    const daysInMonth = new Date(cur.to.getFullYear(), cur.to.getMonth(), 0).getDate();
    const ratio = daysInMonth / dayOfMonth;

    const projection = {
      income:      round2(totalsSoFar.income * ratio),
      expense:     round2(totalsSoFar.expense * ratio),
      billPayment: round2(totalsSoFar.billPayment * ratio),
      investment:  round2(totalsSoFar.investment * ratio),
    };

    // Promedio últimos 3 meses (para predecir el próximo)
    const monthly: Array<{ income: number; expense: number; billPayment: number; investment: number }> = [];
    for (let i = 1; i <= 3; i++) {
      const range = {
        from: new Date(now.getFullYear(), now.getMonth() - i, 1),
        to:   new Date(now.getFullYear(), now.getMonth() - i + 1, 1),
      };
      monthly.push(round2obj(await this.totalByKind(userId, range)));
    }
    const avg3 = monthly.length
      ? {
          income:      round2(monthly.reduce((s, m) => s + m.income, 0) / monthly.length),
          expense:     round2(monthly.reduce((s, m) => s + m.expense, 0) / monthly.length),
          billPayment: round2(monthly.reduce((s, m) => s + m.billPayment, 0) / monthly.length),
          investment:  round2(monthly.reduce((s, m) => s + m.investment, 0) / monthly.length),
        }
      : { income: 0, expense: 0, billPayment: 0, investment: 0 };

    const stats = {
      today: now.toISOString().slice(0, 10),
      dayOfMonth,
      daysInMonth,
      soFarThisMonth: round2obj(totalsSoFar),
      projectionEndOfMonth: projection,
      last3MonthsAverage: avg3,
      forecastNextMonth: avg3,
    };

    const report = await this.gemini.generateForecast(stats);
    return { generatedAt: new Date().toISOString(), stats, report };
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round2obj<T extends Record<string, number>>(o: T): T {
  const r: any = {};
  for (const k in o) r[k] = round2(o[k]);
  return r;
}
