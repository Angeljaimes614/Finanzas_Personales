import { Injectable } from '@nestjs/common';
import { GoalStatus, ReminderStatus, SubscriptionStatus, TrackedItemStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { MemoryService } from '../../memory/memory.service';
import { TrackedItemsService } from '../../tracked-items/tracked-items.service';
import { TrackedItemSnapshot } from '../../gemini/gemini.types';

export interface UserAiContext {
  userId: string;
  profile: { id: string; name: string | null; email: string | null };
  memories: Array<{ key: string; value: string }>;
  activeItems: TrackedItemSnapshot[];
  recentTransactions: Array<{ id: string; kind: string; amount: number; category: string | null; merchant: string | null; occurredAt: string }>;
  activeDebts: Array<{ id: string; counterparty: string; direction: string; amount: number }>;
  activeGoals: Array<{ id: string; name: string; targetAmount: number; currentAmount: number; progress: number }>;
  activeSubscriptions: Array<{ id: string; name: string; amount: number; frequency: string; nextChargeAt: string | null }>;
  upcomingReminders: Array<{ id: string; title: string; dueAt: string }>;
}

/**
 * Construye el "estado mental" del usuario para alimentar a los prompts de IA.
 *
 * Antes esto se hacía a mano en MessagesService (cargar memorias + items).
 * Ahora es UN único lugar — cualquier service que quiera contexto rico lo importa.
 *
 * El builder NO llama a Gemini. Solo agrega datos de DB. Es barato.
 */
@Injectable()
export class AiContextBuilder {
  constructor(
    private readonly prisma: PrismaService,
    private readonly memory: MemoryService,
    private readonly trackedItems: TrackedItemsService,
  ) {}

  async build(userId: string, opts?: { includeRecentTx?: number }): Promise<UserAiContext> {
    const recentTxLimit = opts?.includeRecentTx ?? 10;

    const [user, memories, activeItems, recentTx, activeDebts, activeGoals, activeSubs, upcomingReminders] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true, email: true } }),
      this.memory.list(userId),
      this.trackedItems.activeItems(userId),
      this.prisma.transaction.findMany({
        where: { userId },
        orderBy: { occurredAt: 'desc' },
        take: recentTxLimit,
        select: { id: true, kind: true, amount: true, category: true, merchant: true, occurredAt: true },
      }),
      this.prisma.debt.findMany({
        where: { userId, status: 'OPEN' },
        orderBy: { occurredAt: 'desc' },
        select: { id: true, counterparty: true, direction: true, amount: true },
      }),
      this.prisma.goal.findMany({
        where: { userId, status: GoalStatus.ACTIVE },
        orderBy: { targetDate: 'asc' },
        select: { id: true, name: true, targetAmount: true, currentAmount: true },
      }),
      this.prisma.subscription.findMany({
        where: { userId, status: SubscriptionStatus.ACTIVE },
        orderBy: { nextChargeAt: 'asc' },
        select: { id: true, name: true, amount: true, frequency: true, nextChargeAt: true },
      }),
      this.prisma.reminder.findMany({
        where: { userId, status: ReminderStatus.PENDING, dueAt: { gte: new Date() } },
        orderBy: { dueAt: 'asc' },
        take: 5,
        select: { id: true, title: true, dueAt: true },
      }),
    ]);

    const itemSnapshots: TrackedItemSnapshot[] = activeItems.map((i) => {
      const s = this.trackedItems.serialize(i);
      return {
        id: s.id,
        name: s.name,
        kind: s.kind,
        totalAmount: s.totalAmount,
        paidAmount: s.paidAmount,
        remaining: s.remaining,
        paidInstallments: s.paidInstallments,
        totalInstallments: s.totalInstallments,
      };
    });

    return {
      userId,
      profile: user ?? { id: userId, name: null, email: null },
      memories,
      activeItems: itemSnapshots,
      recentTransactions: recentTx.map((t) => ({
        id: t.id,
        kind: t.kind,
        amount: Number(t.amount),
        category: t.category,
        merchant: t.merchant,
        occurredAt: t.occurredAt.toISOString(),
      })),
      activeDebts: activeDebts.map((d) => ({
        id: d.id, counterparty: d.counterparty, direction: d.direction, amount: Number(d.amount),
      })),
      activeGoals: activeGoals.map((g) => ({
        id: g.id,
        name: g.name,
        targetAmount: Number(g.targetAmount),
        currentAmount: Number(g.currentAmount),
        progress: Number(g.targetAmount) > 0 ? Number(g.currentAmount) / Number(g.targetAmount) : 0,
      })),
      activeSubscriptions: activeSubs.map((s) => ({
        id: s.id,
        name: s.name,
        amount: Number(s.amount),
        frequency: s.frequency,
        nextChargeAt: s.nextChargeAt?.toISOString() ?? null,
      })),
      upcomingReminders: upcomingReminders.map((r) => ({
        id: r.id, title: r.title, dueAt: r.dueAt.toISOString(),
      })),
    };
  }
}
