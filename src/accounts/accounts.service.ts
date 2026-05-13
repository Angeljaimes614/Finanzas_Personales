import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AccountKind, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AccountsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string) {
    const accounts = await this.prisma.account.findMany({
      where: { userId, archived: false },
      orderBy: { createdAt: 'asc' },
      include: { _count: { select: { transactions: true } } },
    });
    return accounts.map((a) => ({
      id: a.id,
      name: a.name,
      kind: a.kind,
      currency: a.currency,
      color: a.color,
      icon: a.icon,
      notes: a.notes,
      initialBalance: Number(a.initialBalance),
      transactionsCount: a._count.transactions,
      createdAt: a.createdAt.toISOString(),
    }));
  }

  async create(userId: string, data: { name: string; kind?: AccountKind; currency?: string; initialBalance?: number; color?: string; icon?: string; notes?: string }) {
    return this.prisma.account.create({
      data: {
        userId,
        name: data.name.trim(),
        kind: data.kind ?? AccountKind.CHECKING,
        currency: data.currency ?? 'USD',
        initialBalance: new Prisma.Decimal(data.initialBalance ?? 0),
        color: data.color,
        icon: data.icon,
        notes: data.notes,
      },
    });
  }

  async update(userId: string, id: string, patch: Partial<{ name: string; kind: AccountKind; color: string; icon: string; notes: string; archived: boolean }>) {
    const acc = await this.prisma.account.findUnique({ where: { id } });
    if (!acc) throw new NotFoundException('Cuenta no encontrada');
    if (acc.userId !== userId) throw new ForbiddenException('No es tuya');
    return this.prisma.account.update({ where: { id }, data: patch });
  }

  async remove(userId: string, id: string) {
    const acc = await this.prisma.account.findUnique({ where: { id } });
    if (!acc) throw new NotFoundException('Cuenta no encontrada');
    if (acc.userId !== userId) throw new ForbiddenException('No es tuya');
    await this.prisma.account.delete({ where: { id } });
    return { ok: true };
  }
}
