import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, SubscriptionFrequency, SubscriptionStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

interface CreateSubInput {
  name: string;
  amount: number;
  currency?: string;
  frequency?: SubscriptionFrequency;
  nextChargeAt?: string;
  accountId?: string;
  categoryId?: string;
  notes?: string;
}

@Injectable()
export class SubscriptionsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string, status?: SubscriptionStatus) {
    const rows = await this.prisma.subscription.findMany({
      where: { userId, ...(status ? { status } : {}) },
      orderBy: { nextChargeAt: 'asc' },
      include: { account: true, category: true },
    });
    return rows.map((s) => ({
      id: s.id,
      name: s.name,
      amount: Number(s.amount),
      currency: s.currency,
      frequency: s.frequency,
      status: s.status,
      nextChargeAt: s.nextChargeAt?.toISOString() ?? null,
      account: s.account ? { id: s.account.id, name: s.account.name } : null,
      category: s.category ? { id: s.category.id, name: s.category.name, icon: s.category.icon } : null,
      notes: s.notes,
      startedAt: s.startedAt.toISOString(),
    }));
  }

  async create(userId: string, data: CreateSubInput) {
    return this.prisma.subscription.create({
      data: {
        userId,
        name: data.name.trim(),
        amount: new Prisma.Decimal(data.amount),
        currency: data.currency ?? 'USD',
        frequency: data.frequency ?? SubscriptionFrequency.MONTHLY,
        nextChargeAt: data.nextChargeAt ? new Date(data.nextChargeAt) : null,
        accountId: data.accountId,
        categoryId: data.categoryId,
        notes: data.notes,
      },
    });
  }

  async update(userId: string, id: string, patch: Partial<CreateSubInput & { status: SubscriptionStatus }>) {
    const s = await this.prisma.subscription.findUnique({ where: { id } });
    if (!s) throw new NotFoundException();
    if (s.userId !== userId) throw new ForbiddenException();
    return this.prisma.subscription.update({
      where: { id },
      data: {
        ...patch,
        amount: patch.amount != null ? new Prisma.Decimal(patch.amount) : undefined,
        nextChargeAt: patch.nextChargeAt ? new Date(patch.nextChargeAt) : undefined,
        cancelledAt: patch.status === SubscriptionStatus.CANCELLED ? new Date() : undefined,
      },
    });
  }

  async remove(userId: string, id: string) {
    const s = await this.prisma.subscription.findUnique({ where: { id } });
    if (!s) throw new NotFoundException();
    if (s.userId !== userId) throw new ForbiddenException();
    await this.prisma.subscription.delete({ where: { id } });
    return { ok: true };
  }
}
