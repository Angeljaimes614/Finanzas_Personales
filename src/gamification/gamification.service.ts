import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TransactionKind, MessageSource } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  BADGE_CATALOG,
  UserStats,
  xpToLevel,
  xpProgress,
} from './badges.catalog';

export interface AwardResult {
  xpEarned: number;
  totalXp: number;
  level: number;
  levelUp: boolean;
  previousLevel: number;
  newBadges: Array<{ code: string; name: string; icon: string; xpBonus: number }>;
  streakRegistration: { current: number; longest: number };
}

@Injectable()
export class GamificationService {
  private readonly logger = new Logger(GamificationService.name);
  private readonly defaultUserId: string;

  constructor(private readonly prisma: PrismaService, config: ConfigService) {
    this.defaultUserId = config.get<string>(
      'DEV_DEFAULT_USER_ID',
      '00000000-0000-0000-0000-000000000001',
    );
  }

  resolveUser(userId?: string) {
    return userId ?? this.defaultUserId;
  }

  /** Suma XP, recalcula nivel, retorna info del cambio. */
  async addXp(userId: string, amount: number) {
    if (amount <= 0) {
      const u = await this.prisma.user.findUnique({ where: { id: userId } });
      return {
        xpEarned: 0,
        totalXp: u?.xp ?? 0,
        level: u?.level ?? 1,
        previousLevel: u?.level ?? 1,
        levelUp: false,
      };
    }
    const before = await this.prisma.user.findUnique({ where: { id: userId } });
    const prevLevel = before?.level ?? 1;
    const newXp = (before?.xp ?? 0) + amount;
    const newLevel = xpToLevel(newXp);
    await this.prisma.user.update({
      where: { id: userId },
      data: { xp: newXp, level: newLevel },
    });
    return {
      xpEarned: amount,
      totalXp: newXp,
      level: newLevel,
      previousLevel: prevLevel,
      levelUp: newLevel > prevLevel,
    };
  }

  /** Actualiza streak diario. Mismo día = no cambia; día consecutivo = +1; gap = reset a 1. */
  async tickStreak(userId: string, kind: 'registration' | 'savings', when = new Date()) {
    const today = startOfDay(when);
    const existing = await this.prisma.userStreak.findUnique({
      where: { userId_kind: { userId, kind } },
    });

    if (!existing) {
      const created = await this.prisma.userStreak.create({
        data: { userId, kind, current: 1, longest: 1, lastDate: today },
      });
      return { current: created.current, longest: created.longest, changed: true };
    }

    const last = existing.lastDate ? startOfDay(existing.lastDate) : null;
    if (last && last.getTime() === today.getTime()) {
      // Mismo día: no cambia
      return { current: existing.current, longest: existing.longest, changed: false };
    }

    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const isConsecutive = last && last.getTime() === yesterday.getTime();
    const newCurrent = isConsecutive ? existing.current + 1 : 1;
    const newLongest = Math.max(existing.longest, newCurrent);

    await this.prisma.userStreak.update({
      where: { userId_kind: { userId, kind } },
      data: { current: newCurrent, longest: newLongest, lastDate: today },
    });

    return { current: newCurrent, longest: newLongest, changed: true };
  }

  /** Evalúa todos los badges y desbloquea los que apliquen. Devuelve los nuevos. */
  async checkBadges(userId: string) {
    const stats = await this.computeStats(userId);
    const already = await this.prisma.userBadge.findMany({
      where: { userId },
      select: { code: true },
    });
    const owned = new Set(already.map((b) => b.code));

    const newOnes: Array<{ code: string; name: string; icon: string; xpBonus: number }> = [];
    for (const def of BADGE_CATALOG) {
      if (owned.has(def.code)) continue;
      if (def.condition(stats)) {
        try {
          await this.prisma.userBadge.create({
            data: { userId, code: def.code },
          });
          newOnes.push({
            code: def.code,
            name: def.name,
            icon: def.icon,
            xpBonus: def.xpReward,
          });
        } catch (err) {
          // race condition: badge ya creado. Ignorar.
        }
      }
    }

    if (newOnes.length > 0) {
      const totalBonus = newOnes.reduce((s, b) => s + b.xpBonus, 0);
      if (totalBonus > 0) {
        await this.addXp(userId, totalBonus);
      }
    }

    return newOnes;
  }

  /** Perfil completo del usuario: XP, level, badges, streaks. */
  async profile(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      return {
        xp: 0,
        level: 1,
        progress: xpProgress(0),
        badges: [],
        streaks: [],
        totalBadgesAvailable: BADGE_CATALOG.length,
      };
    }

    const [badgeRows, streakRows] = await Promise.all([
      this.prisma.userBadge.findMany({ where: { userId }, orderBy: { unlockedAt: 'desc' } }),
      this.prisma.userStreak.findMany({ where: { userId } }),
    ]);

    const unlockedCodes = new Set(badgeRows.map((b) => b.code));
    const badges = BADGE_CATALOG.map((def) => ({
      code: def.code,
      name: def.name,
      description: def.description,
      icon: def.icon,
      xpReward: def.xpReward,
      unlocked: unlockedCodes.has(def.code),
      unlockedAt: badgeRows.find((b) => b.code === def.code)?.unlockedAt.toISOString() ?? null,
    }));

    return {
      xp: user.xp,
      level: user.level,
      progress: xpProgress(user.xp),
      badges,
      streaks: streakRows.map((s) => ({
        kind: s.kind,
        current: s.current,
        longest: s.longest,
        lastDate: s.lastDate?.toISOString() ?? null,
      })),
      unlockedCount: badgeRows.length,
      totalBadgesAvailable: BADGE_CATALOG.length,
    };
  }

  // ---------- helpers ----------

  private async computeStats(userId: string): Promise<UserStats> {
    const [txGroup, debtsCount, items, completed, regStreak, savStreak, categoriesGroup, messagesCount] =
      await Promise.all([
        this.prisma.transaction.groupBy({
          by: ['source'],
          where: { userId },
          _count: { _all: true },
        }),
        this.prisma.debt.count({ where: { userId } }),
        this.prisma.trackedItem.count({ where: { userId } }),
        this.prisma.trackedItem.count({ where: { userId, status: 'COMPLETED' } }),
        this.prisma.userStreak.findUnique({ where: { userId_kind: { userId, kind: 'registration' } } }),
        this.prisma.userStreak.findUnique({ where: { userId_kind: { userId, kind: 'savings' } } }),
        this.prisma.transaction.groupBy({
          by: ['category'],
          where: { userId, kind: TransactionKind.EXPENSE, category: { not: null } },
          _count: { _all: true },
        }),
        this.prisma.transaction.count({ where: { userId } }),
      ]);

    let totalImages = 0;
    let totalAudio = 0;
    let totalTransactions = 0;
    for (const g of txGroup) {
      totalTransactions += g._count._all;
      if (g.source === MessageSource.IMAGE || g.source === MessageSource.MIXED) {
        totalImages += g._count._all;
      }
      if (g.source === MessageSource.AUDIO) {
        totalAudio += g._count._all;
      }
    }

    // Meses con balance positivo (income > expense + bills + investment)
    const monthRows = await this.prisma.$queryRaw<
      Array<{ month: Date; income: string; expense: string; bills: string; invest: string }>
    >`
      SELECT
        DATE_TRUNC('month', "occurredAt") AS month,
        COALESCE(SUM(CASE WHEN kind = 'INCOME' THEN amount ELSE 0 END), 0)::text AS income,
        COALESCE(SUM(CASE WHEN kind = 'EXPENSE' THEN amount ELSE 0 END), 0)::text AS expense,
        COALESCE(SUM(CASE WHEN kind = 'BILL_PAYMENT' THEN amount ELSE 0 END), 0)::text AS bills,
        COALESCE(SUM(CASE WHEN kind = 'INVESTMENT' THEN amount ELSE 0 END), 0)::text AS invest
      FROM "Transaction"
      WHERE "userId" = ${userId}::uuid
      GROUP BY month
    `;
    const monthsPositive = monthRows.filter((m) => {
      return Number(m.income) > Number(m.expense) + Number(m.bills) + Number(m.invest);
    }).length;

    return {
      totalTransactions: messagesCount,
      totalDebts: debtsCount,
      totalTrackedItems: items,
      completedTrackedItems: completed,
      totalImagesProcessed: totalImages,
      totalAudioProcessed: totalAudio,
      registrationStreakLongest: regStreak?.longest ?? 0,
      registrationStreakCurrent: regStreak?.current ?? 0,
      savingsStreakLongest: savStreak?.longest ?? 0,
      monthsWithPositiveBalance: monthsPositive,
      totalMessages: messagesCount + debtsCount,
      uniqueCategoriesUsed: categoriesGroup.length,
    };
  }
}

function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}
