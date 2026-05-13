import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DebtDirection, DebtStatus, MessageSource, Prisma } from '@prisma/client';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PrismaService } from '../prisma/prisma.service';
import { EVT, DebtCreatedPayload } from '../events/events.constants';

interface CreateDebtInput {
  counterparty: string;
  direction: DebtDirection;
  amount: number;
  currency?: string;
  description?: string;
  occurredAt?: string;
  groupId?: string;
}

@Injectable()
export class DebtsService {
  private readonly defaultUserId: string;
  private readonly defaultCurrency: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventEmitter2,
    config: ConfigService,
  ) {
    this.defaultUserId = config.get<string>(
      'DEV_DEFAULT_USER_ID',
      '00000000-0000-0000-0000-000000000001',
    );
    this.defaultCurrency = config.get<string>('DEFAULT_CURRENCY', 'USD');
  }

  resolveUser(userId?: string) {
    return userId ?? this.defaultUserId;
  }

  async list(userId: string, status?: DebtStatus) {
    const debts = await this.prisma.debt.findMany({
      where: { userId, ...(status ? { status } : {}) },
      orderBy: { occurredAt: 'desc' },
    });
    return debts.map((d) => ({
      id: d.id,
      counterparty: d.counterparty,
      direction: d.direction,
      amount: Number(d.amount),
      currency: d.currency,
      status: d.status,
      description: d.description,
      occurredAt: d.occurredAt.toISOString(),
      rawMessage: d.rawMessage,
    }));
  }

  async get(userId: string, id: string) {
    const d = await this.prisma.debt.findUnique({ where: { id } });
    if (!d) throw new NotFoundException('Deuda no encontrada');
    if (d.userId !== userId) throw new ForbiddenException();
    return d;
  }

  async summary(userId: string) {
    const grouped = await this.prisma.debt.groupBy({
      by: ['direction', 'status'],
      where: { userId },
      _sum: { amount: true },
      _count: { _all: true },
    });

    let theyOweMeOpen = 0;
    let iOweOpen = 0;
    let countTheyOweMe = 0;
    let countIOwe = 0;

    for (const g of grouped) {
      if (g.status !== DebtStatus.OPEN) continue;
      const amount = Number(g._sum.amount ?? 0);
      if (g.direction === DebtDirection.THEY_OWE_ME) {
        theyOweMeOpen += amount;
        countTheyOweMe += g._count._all;
      } else {
        iOweOpen += amount;
        countIOwe += g._count._all;
      }
    }

    return {
      currency: this.defaultCurrency,
      theyOweMe: { amount: round2(theyOweMeOpen), count: countTheyOweMe },
      iOwe:      { amount: round2(iOweOpen),      count: countIOwe },
      net:       round2(theyOweMeOpen - iOweOpen),
    };
  }

  async create(userId: string, dto: CreateDebtInput) {
    const debt = await this.prisma.debt.create({
      data: {
        userId,
        groupId: dto.groupId ?? null,
        counterparty: dto.counterparty.trim(),
        direction: dto.direction,
        amount: new Prisma.Decimal(dto.amount),
        currency: dto.currency ?? this.defaultCurrency,
        description: dto.description,
        occurredAt: dto.occurredAt ? new Date(dto.occurredAt) : new Date(),
        source: MessageSource.TEXT,
        rawMessage: `[manual] ${dto.direction} ${dto.amount} con ${dto.counterparty}`,
      },
    });
    this.events.emit(EVT.DEBT_CREATED, {
      userId, debtId: debt.id, direction: dto.direction,
      amount: dto.amount, counterparty: dto.counterparty,
    } satisfies DebtCreatedPayload);
    return debt;
  }

  async update(userId: string, id: string, patch: Partial<CreateDebtInput & { status: DebtStatus }>) {
    const d = await this.prisma.debt.findUnique({ where: { id } });
    if (!d) throw new NotFoundException();
    if (d.userId !== userId) throw new ForbiddenException();
    return this.prisma.debt.update({
      where: { id },
      data: {
        ...(patch.counterparty ? { counterparty: patch.counterparty.trim() } : {}),
        ...(patch.amount != null ? { amount: new Prisma.Decimal(patch.amount) } : {}),
        ...(patch.currency ? { currency: patch.currency } : {}),
        ...(patch.description !== undefined ? { description: patch.description } : {}),
        ...(patch.occurredAt ? { occurredAt: new Date(patch.occurredAt) } : {}),
        ...(patch.status ? { status: patch.status } : {}),
      },
    });
  }

  async settle(userId: string, id: string) {
    const d = await this.prisma.debt.findUnique({ where: { id } });
    if (!d) throw new NotFoundException();
    if (d.userId !== userId) throw new ForbiddenException();
    return this.prisma.debt.update({
      where: { id },
      data: { status: DebtStatus.SETTLED },
    });
  }

  async remove(userId: string, id: string) {
    const d = await this.prisma.debt.findUnique({ where: { id } });
    if (!d) throw new NotFoundException();
    if (d.userId !== userId) throw new ForbiddenException();
    await this.prisma.debt.delete({ where: { id } });
    return { ok: true };
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
