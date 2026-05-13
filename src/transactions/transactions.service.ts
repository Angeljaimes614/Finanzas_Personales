import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MessageSource, Prisma, TransactionKind } from '@prisma/client';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PrismaService } from '../prisma/prisma.service';
import { GroupsService } from '../groups/groups.service';
import { EVT, TxCreatedPayload } from '../events/events.constants';
import { CreateTransactionDto, TransactionListDto, UpdateTransactionDto } from './dto/transaction.dto';

@Injectable()
export class TransactionsService {
  private readonly defaultCurrency: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly groups: GroupsService,
    private readonly events: EventEmitter2,
    config: ConfigService,
  ) {
    this.defaultCurrency = config.get<string>('DEFAULT_CURRENCY', 'USD');
  }

  async list(userId: string, q: TransactionListDto) {
    const where: Prisma.TransactionWhereInput = {
      ...(q.groupId ? { groupId: q.groupId } : { userId }),
      ...(q.kind ? { kind: q.kind } : {}),
      ...(q.category ? { category: q.category } : {}),
      ...(q.accountId ? { accountId: q.accountId } : {}),
      ...(q.merchant ? { merchant: { contains: q.merchant, mode: 'insensitive' } } : {}),
      ...(q.from || q.to
        ? {
            occurredAt: {
              ...(q.from ? { gte: new Date(q.from) } : {}),
              ...(q.to ? { lt: new Date(q.to) } : {}),
            },
          }
        : {}),
    };

    // Si filtra por groupId, verificar membresía
    if (q.groupId) await this.groups.assertMember(userId, q.groupId);

    const [rows, total] = await Promise.all([
      this.prisma.transaction.findMany({
        where,
        orderBy: { occurredAt: 'desc' },
        take: Math.min(q.limit ?? 50, 200),
        skip: q.offset ?? 0,
        include: { account: { select: { id: true, name: true, icon: true } } },
      }),
      this.prisma.transaction.count({ where }),
    ]);

    return {
      total,
      limit: q.limit ?? 50,
      offset: q.offset ?? 0,
      items: rows.map((t) => ({
        id: t.id,
        kind: t.kind,
        amount: Number(t.amount),
        currency: t.currency,
        category: t.category,
        merchant: t.merchant,
        description: t.description,
        occurredAt: t.occurredAt.toISOString(),
        source: t.source,
        rawMessage: t.rawMessage,
        account: t.account,
        accountId: t.accountId,
        categoryId: t.categoryId,
        groupId: t.groupId,
        createdAt: t.createdAt.toISOString(),
      })),
    };
  }

  async get(userId: string, id: string) {
    const t = await this.prisma.transaction.findUnique({
      where: { id },
      include: {
        account: true,
        categoryRef: true,
        uploads: { select: { id: true, filename: true, mimeType: true } },
      },
    });
    if (!t) throw new NotFoundException('Transacción no encontrada');
    if (t.userId !== userId) {
      // Permitir si es del grupo del que es miembro
      if (t.groupId) {
        await this.groups.assertMember(userId, t.groupId);
      } else {
        throw new ForbiddenException('No es tuya');
      }
    }
    return {
      id: t.id,
      kind: t.kind,
      amount: Number(t.amount),
      currency: t.currency,
      category: t.category,
      merchant: t.merchant,
      description: t.description,
      occurredAt: t.occurredAt.toISOString(),
      source: t.source,
      rawMessage: t.rawMessage,
      account: t.account,
      categoryRef: t.categoryRef,
      uploads: t.uploads,
      groupId: t.groupId,
    };
  }

  async create(userId: string, dto: CreateTransactionDto) {
    if (dto.groupId) await this.groups.assertMember(userId, dto.groupId);

    const tx = await this.prisma.transaction.create({
      data: {
        userId,
        groupId: dto.groupId,
        accountId: dto.accountId,
        categoryId: dto.categoryId,
        kind: dto.kind,
        amount: new Prisma.Decimal(dto.amount),
        currency: dto.currency ?? this.defaultCurrency,
        category: dto.category,
        merchant: dto.merchant,
        description: dto.description,
        occurredAt: dto.occurredAt ? new Date(dto.occurredAt) : new Date(),
        source: MessageSource.TEXT,
        rawMessage: `[manual] ${dto.kind} ${dto.amount}${dto.category ? ' ' + dto.category : ''}`,
      },
    });

    this.events.emit(EVT.TX_CREATED, {
      userId,
      transactionId: tx.id,
      kind: tx.kind,
      amount: dto.amount,
      source: MessageSource.TEXT,
      groupId: dto.groupId,
    } satisfies TxCreatedPayload);

    return this.get(userId, tx.id);
  }

  async update(userId: string, id: string, dto: UpdateTransactionDto) {
    const t = await this.prisma.transaction.findUnique({ where: { id } });
    if (!t) throw new NotFoundException();
    if (t.userId !== userId) throw new ForbiddenException();

    return this.prisma.transaction.update({
      where: { id },
      data: {
        ...(dto.kind ? { kind: dto.kind } : {}),
        ...(dto.amount != null ? { amount: new Prisma.Decimal(dto.amount) } : {}),
        ...(dto.currency ? { currency: dto.currency } : {}),
        ...(dto.category !== undefined ? { category: dto.category } : {}),
        ...(dto.merchant !== undefined ? { merchant: dto.merchant } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.occurredAt ? { occurredAt: new Date(dto.occurredAt) } : {}),
        ...(dto.accountId !== undefined ? { accountId: dto.accountId } : {}),
        ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId } : {}),
      },
    });
  }

  async remove(userId: string, id: string) {
    const t = await this.prisma.transaction.findUnique({ where: { id } });
    if (!t) throw new NotFoundException();
    if (t.userId !== userId) throw new ForbiddenException();
    await this.prisma.transaction.delete({ where: { id } });
    return { ok: true };
  }
}
