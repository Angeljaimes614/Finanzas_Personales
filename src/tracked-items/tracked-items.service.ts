import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  TrackedItem,
  TrackedItemKind,
  TrackedItemStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface CreateItemInput {
  name: string;
  kind?: TrackedItemKind;
  totalAmount?: number | null;
  installmentAmount?: number | null;
  totalInstallments?: number | null;
  currency?: string;
  rawMessage?: string;
  groupId?: string;
}

export interface PaymentInput {
  amount: number;
  rawMessage?: string;
}

@Injectable()
export class TrackedItemsService {
  private readonly logger = new Logger(TrackedItemsService.name);
  private readonly defaultUserId: string;
  private readonly defaultCurrency: string;

  constructor(private readonly prisma: PrismaService, config: ConfigService) {
    this.defaultUserId = config.get<string>(
      'DEV_DEFAULT_USER_ID',
      '00000000-0000-0000-0000-000000000001',
    );
    this.defaultCurrency = config.get<string>('DEFAULT_CURRENCY', 'USD');
  }

  resolveUser(userId?: string) {
    return userId ?? this.defaultUserId;
  }

  /** Items activos (lo que la IA puede usar para hacer matching). */
  async activeItems(userId: string): Promise<TrackedItem[]> {
    return this.prisma.trackedItem.findMany({
      where: { userId, status: TrackedItemStatus.ACTIVE },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async list(userId: string, status?: TrackedItemStatus) {
    const items = await this.prisma.trackedItem.findMany({
      where: { userId, ...(status ? { status } : {}) },
      orderBy: [{ status: 'asc' }, { updatedAt: 'desc' }],
    });
    return items.map((i) => this.serialize(i));
  }

  async get(userId: string, id: string) {
    const item = await this.prisma.trackedItem.findFirst({
      where: { id, userId },
      include: { events: { orderBy: { occurredAt: 'desc' } } },
    });
    if (!item) throw new NotFoundException(`Item ${id} no encontrado`);
    return {
      ...this.serialize(item),
      events: item.events.map((e) => ({
        id: e.id,
        amount: Number(e.amount),
        installmentNo: e.installmentNo,
        occurredAt: e.occurredAt.toISOString(),
        rawMessage: e.rawMessage,
      })),
    };
  }

  async remove(userId: string, id: string) {
    const item = await this.prisma.trackedItem.findFirst({ where: { id, userId } });
    if (!item) throw new NotFoundException(`Item ${id} no encontrado`);
    await this.prisma.trackedItem.delete({ where: { id } });
    return { ok: true };
  }

  /** Crea un nuevo TrackedItem para el usuario (opcionalmente asociado a un grupo). */
  async create(userId: string, input: CreateItemInput): Promise<TrackedItem> {
    return this.prisma.trackedItem.create({
      data: {
        userId,
        groupId: input.groupId ?? null,
        name: input.name.trim(),
        kind: input.kind ?? TrackedItemKind.INSTALLMENT_PURCHASE,
        totalAmount: input.totalAmount ?? null,
        installmentAmount: input.installmentAmount ?? null,
        totalInstallments: input.totalInstallments ?? null,
        currency: input.currency ?? this.defaultCurrency,
      },
    });
  }

  /**
   * Encuentra un item activo cuyo nombre matchea al string dado.
   * Matching difuso: case-insensitive, contains, palabras significativas.
   */
  async findMatch(userId: string, query: string): Promise<TrackedItem | null> {
    if (!query || !query.trim()) return null;
    const items = await this.activeItems(userId);
    if (items.length === 0) return null;

    const q = normalize(query);
    const qWords = q.split(/\s+/).filter((w) => w.length > 2);

    // 1) Match exacto por nombre
    const exact = items.find((i) => normalize(i.name) === q);
    if (exact) return exact;

    // 2) Match si el item incluye el query o viceversa
    const contains = items.find((i) => {
      const n = normalize(i.name);
      return n.includes(q) || q.includes(n);
    });
    if (contains) return contains;

    // 3) Match por palabras: al menos una palabra significativa del query aparece en el nombre
    const wordMatch = items.find((i) => {
      const n = normalize(i.name);
      return qWords.some((w) => n.includes(w));
    });
    if (wordMatch) return wordMatch;

    return null;
  }

  /** Aplica un pago: suma al paidAmount, incrementa cuotas, marca completado si saldo = 0. */
  async addPayment(itemId: string, payment: PaymentInput): Promise<TrackedItem> {
    return this.prisma.$transaction(async (tx) => {
      const item = await tx.trackedItem.findUnique({ where: { id: itemId } });
      if (!item) throw new NotFoundException(`Item ${itemId} no encontrado`);

      const newPaid = Number(item.paidAmount) + payment.amount;
      const newPaidInst = item.paidInstallments + 1;
      const total = item.totalAmount ? Number(item.totalAmount) : null;
      const reachedTotal = total != null && newPaid >= total - 0.01;

      await tx.trackedItemEvent.create({
        data: {
          itemId: item.id,
          amount: payment.amount,
          installmentNo: newPaidInst,
          rawMessage: payment.rawMessage,
        },
      });

      const updated = await tx.trackedItem.update({
        where: { id: itemId },
        data: {
          paidAmount: new Prisma.Decimal(newPaid),
          paidInstallments: newPaidInst,
          status: reachedTotal ? TrackedItemStatus.COMPLETED : item.status,
          completedAt: reachedTotal ? new Date() : item.completedAt,
        },
      });

      return updated;
    });
  }

  async markCompleted(itemId: string): Promise<TrackedItem> {
    return this.prisma.trackedItem.update({
      where: { id: itemId },
      data: { status: TrackedItemStatus.COMPLETED, completedAt: new Date() },
    });
  }

  /** Texto resumen para enriquecer el reply de la IA. */
  progressLine(item: TrackedItem): string {
    const paid = Number(item.paidAmount);
    const total = item.totalAmount ? Number(item.totalAmount) : null;
    const remaining = total != null ? Math.max(0, total - paid) : null;

    if (total != null && item.totalInstallments) {
      return `Cuota ${item.paidInstallments}${
        item.totalInstallments ? ' de ' + item.totalInstallments : ''
      } — pagado $${round2(paid)} de $${round2(total)}${
        remaining != null ? `, te faltan $${round2(remaining)}` : ''
      }.`;
    }
    if (total != null) {
      return `Pagado $${round2(paid)} de $${round2(total)}${
        remaining != null ? `, te faltan $${round2(remaining)}` : ''
      }.`;
    }
    return `Aporte ${item.paidInstallments} registrado — total acumulado $${round2(paid)}.`;
  }

  serialize(item: TrackedItem) {
    const paid = Number(item.paidAmount);
    const total = item.totalAmount ? Number(item.totalAmount) : null;
    const remaining = total != null ? Math.max(0, total - paid) : null;
    const progress = total != null ? Math.min(1, paid / total) : null;
    return {
      id: item.id,
      name: item.name,
      kind: item.kind,
      status: item.status,
      currency: item.currency,
      totalAmount: total,
      paidAmount: round2(paid),
      remaining: remaining != null ? round2(remaining) : null,
      progress: progress != null ? round2(progress) : null,
      installmentAmount: item.installmentAmount ? Number(item.installmentAmount) : null,
      totalInstallments: item.totalInstallments,
      paidInstallments: item.paidInstallments,
      notes: item.notes,
      startedAt: item.startedAt.toISOString(),
      completedAt: item.completedAt?.toISOString() ?? null,
    };
  }
}

function normalize(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
}
function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
