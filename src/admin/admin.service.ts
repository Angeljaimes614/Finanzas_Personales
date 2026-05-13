import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';

const startupTime = Date.now();

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService, private readonly config: ConfigService) {}

  // ---------- OVERVIEW ----------

  async overview() {
    const startOfDay = new Date(); startOfDay.setHours(0, 0, 0, 0);
    const startOfWeek = new Date(); startOfWeek.setDate(startOfWeek.getDate() - 7); startOfWeek.setHours(0,0,0,0);
    const startOfMonth = new Date(); startOfMonth.setDate(1); startOfMonth.setHours(0,0,0,0);

    const [
      totalUsers, totalTransactions, totalDebts, totalGroups,
      totalTrackedItems, totalMemories, totalBadges,
      newUsersToday, newUsersWeek,
      txToday, txWeek, txMonth,
      authLoginsToday, authRegistersWeek,
      aiCallsLikely,
      flowToday, flowMonth,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.transaction.count(),
      this.prisma.debt.count(),
      this.prisma.group.count(),
      this.prisma.trackedItem.count(),
      this.prisma.userMemory.count(),
      this.prisma.userBadge.count(),

      this.prisma.user.count({ where: { createdAt: { gte: startOfDay } } }),
      this.prisma.user.count({ where: { createdAt: { gte: startOfWeek } } }),

      this.prisma.transaction.count({ where: { createdAt: { gte: startOfDay } } }),
      this.prisma.transaction.count({ where: { createdAt: { gte: startOfWeek } } }),
      this.prisma.transaction.count({ where: { createdAt: { gte: startOfMonth } } }),

      this.prisma.auditLog.count({ where: { action: 'auth.login', createdAt: { gte: startOfDay } } }),
      this.prisma.auditLog.count({ where: { action: 'auth.register', createdAt: { gte: startOfWeek } } }),

      // Proxy: cada transacción/deuda nueva implicó ~2 llamadas Gemini (interpret + memory).
      this.prisma.transaction.count({ where: { createdAt: { gte: startOfDay } } }).then((n) => n * 2),

      this.prisma.transaction.aggregate({
        _sum: { amount: true },
        where: { createdAt: { gte: startOfDay } },
      }),
      this.prisma.transaction.aggregate({
        _sum: { amount: true },
        where: { createdAt: { gte: startOfMonth } },
      }),
    ]);

    return {
      generatedAt: new Date().toISOString(),
      totals: {
        users: totalUsers,
        transactions: totalTransactions,
        debts: totalDebts,
        groups: totalGroups,
        trackedItems: totalTrackedItems,
        memories: totalMemories,
        badges: totalBadges,
      },
      growth: {
        newUsersToday,
        newUsersWeek,
        txToday,
        txWeek,
        txMonth,
        authLoginsToday,
        authRegistersWeek,
      },
      financialFlow: {
        today: Number(flowToday._sum.amount ?? 0),
        thisMonth: Number(flowMonth._sum.amount ?? 0),
      },
      aiUsage: {
        callsTodayEstimate: aiCallsLikely,
        model: this.config.get<string>('GEMINI_MODEL', 'gemini-2.5-flash'),
      },
    };
  }

  // ---------- USERS ----------

  async users(search?: string, limit = 50) {
    const q = search?.trim();
    const where = q
      ? {
          OR: [
            { email: { contains: q, mode: 'insensitive' as const } },
            { name: { contains: q, mode: 'insensitive' as const } },
            { id: q.length === 36 ? q : undefined },
          ].filter(Boolean) as any,
        }
      : {};

    const rows = await this.prisma.user.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: Math.min(limit, 200),
      select: {
        id: true, email: true, name: true, roles: true, xp: true, level: true,
        createdAt: true, lastLoginAt: true,
        _count: {
          select: {
            transactions: true,
            debts: true,
            trackedItems: true,
            groupMemberships: true,
            badges: true,
          },
        },
      },
    });

    return rows.map((u) => ({
      id: u.id,
      email: u.email,
      name: u.name,
      roles: u.roles,
      xp: u.xp,
      level: u.level,
      createdAt: u.createdAt.toISOString(),
      lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
      counts: u._count,
    }));
  }

  async userDetail(userId: string) {
    const u = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        _count: {
          select: {
            transactions: true, debts: true, trackedItems: true,
            groupMemberships: true, badges: true, memories: true,
          },
        },
        groupMemberships: {
          include: { group: { select: { id: true, name: true, kind: true } } },
        },
      },
    });
    if (!u) return null;
    return {
      id: u.id, email: u.email, name: u.name, phone: u.phone,
      roles: u.roles, xp: u.xp, level: u.level,
      createdAt: u.createdAt.toISOString(),
      lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
      counts: u._count,
      groups: u.groupMemberships.map((m) => ({
        id: m.group.id, name: m.group.name, kind: m.group.kind, role: m.role,
      })),
    };
  }

  // ---------- ACTIVITY ----------

  async activity() {
    const dayMs = 24 * 60 * 60 * 1000;
    const now = new Date(); const today = new Date(now); today.setHours(0,0,0,0);

    // DAU: usuarios distintos que tienen evento en audit hoy
    // WAU/MAU: ventana 7/30 días
    const wstart = new Date(today); wstart.setDate(wstart.getDate() - 6);
    const mstart = new Date(today); mstart.setDate(mstart.getDate() - 29);

    const [dauRows, wauRows, mauRows] = await Promise.all([
      this.prisma.auditLog.findMany({
        where: { userId: { not: null }, createdAt: { gte: today } },
        select: { userId: true },
        distinct: ['userId'],
      }),
      this.prisma.auditLog.findMany({
        where: { userId: { not: null }, createdAt: { gte: wstart } },
        select: { userId: true },
        distinct: ['userId'],
      }),
      this.prisma.auditLog.findMany({
        where: { userId: { not: null }, createdAt: { gte: mstart } },
        select: { userId: true },
        distinct: ['userId'],
      }),
    ]);

    // Mensajes/transacciones por día — últimos 14 días
    const txByDay = await this.prisma.$queryRaw<Array<{ day: Date; n: bigint }>>`
      SELECT DATE_TRUNC('day', "createdAt") AS day, COUNT(*)::bigint AS n
      FROM "Transaction"
      WHERE "createdAt" >= ${new Date(today.getTime() - 13 * dayMs)}
      GROUP BY day ORDER BY day ASC
    `;
    const usersByDay = await this.prisma.$queryRaw<Array<{ day: Date; n: bigint }>>`
      SELECT DATE_TRUNC('day', "createdAt") AS day, COUNT(*)::bigint AS n
      FROM "User"
      WHERE "createdAt" >= ${new Date(today.getTime() - 13 * dayMs)}
      GROUP BY day ORDER BY day ASC
    `;

    const series: Array<{ date: string; transactions: number; newUsers: number }> = [];
    for (let i = 0; i < 14; i++) {
      const d = new Date(today.getTime() - (13 - i) * dayMs);
      const key = d.toISOString().slice(0, 10);
      const t = txByDay.find((r) => r.day.toISOString().slice(0, 10) === key);
      const u = usersByDay.find((r) => r.day.toISOString().slice(0, 10) === key);
      series.push({
        date: key,
        transactions: t ? Number(t.n) : 0,
        newUsers: u ? Number(u.n) : 0,
      });
    }

    return {
      dau: dauRows.length,
      wau: wauRows.length,
      mau: mauRows.length,
      series,
    };
  }

  // ---------- AUDIT ----------

  async audit(action?: string, status?: string, limit = 100) {
    return this.prisma.auditLog.findMany({
      where: {
        ...(action ? { action } : {}),
        ...(status ? { status } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: Math.min(limit, 500),
      include: { user: { select: { id: true, email: true, name: true } } },
    });
  }

  // ---------- ERRORS ----------

  async errors(limit = 50) {
    return this.prisma.auditLog.findMany({
      where: { status: 'fail' },
      orderBy: { createdAt: 'desc' },
      take: Math.min(limit, 200),
      include: { user: { select: { id: true, email: true } } },
    });
  }

  // ---------- HEALTH ----------

  async health() {
    let dbOk = false;
    let dbLatency: number | null = null;
    try {
      const start = Date.now();
      await this.prisma.$queryRaw`SELECT 1`;
      dbLatency = Date.now() - start;
      dbOk = true;
    } catch {
      dbOk = false;
    }

    const geminiKey = this.config.get<string>('GEMINI_API_KEY') ?? '';
    const geminiOk = !!(geminiKey && geminiKey !== 'pega-aqui-tu-key');

    const memUsage = process.memoryUsage();

    return {
      service: 'finanzas-ia-backend',
      uptimeSeconds: Math.round((Date.now() - startupTime) / 1000),
      nodeVersion: process.version,
      pid: process.pid,
      memory: {
        rssMb: Math.round(memUsage.rss / 1024 / 1024),
        heapUsedMb: Math.round(memUsage.heapUsed / 1024 / 1024),
        heapTotalMb: Math.round(memUsage.heapTotal / 1024 / 1024),
      },
      checks: {
        database: { ok: dbOk, latencyMs: dbLatency },
        gemini: { ok: geminiOk, model: this.config.get<string>('GEMINI_MODEL', 'gemini-2.5-flash') },
        env: this.config.get<string>('NODE_ENV', 'development'),
      },
    };
  }
}
