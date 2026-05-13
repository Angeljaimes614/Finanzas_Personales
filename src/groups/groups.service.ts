import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GroupRole, GroupKind, TransactionKind } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface CreateGroupInput {
  name: string;
  kind?: GroupKind;
  currency?: string;
}

export interface AddMemberInput {
  /** Nombre del nuevo miembro (se crea un User placeholder si no se pasa userId existente) */
  name?: string;
  /** Si ya existe un User, su id */
  userId?: string;
  role?: GroupRole;
}

@Injectable()
export class GroupsService {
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

  // ---------- listing ----------

  async list(userId: string) {
    const rows = await this.prisma.groupMember.findMany({
      where: { userId },
      include: {
        group: { include: { _count: { select: { members: true } } } },
      },
      orderBy: { joinedAt: 'asc' },
    });
    return rows.map((m) => ({
      id: m.group.id,
      name: m.group.name,
      kind: m.group.kind,
      currency: m.group.currency,
      myRole: m.role,
      memberCount: m.group._count.members,
      createdAt: m.group.createdAt.toISOString(),
    }));
  }

  async detail(actingUserId: string, groupId: string) {
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
      include: {
        members: {
          include: { user: { select: { id: true, name: true, phone: true } } },
          orderBy: { joinedAt: 'asc' },
        },
      },
    });
    if (!group) throw new NotFoundException('Grupo no encontrado');
    const isMember = group.members.some((m) => m.userId === actingUserId);
    if (!isMember) throw new ForbiddenException('No eres miembro de este grupo');

    return {
      id: group.id,
      name: group.name,
      kind: group.kind,
      currency: group.currency,
      createdBy: group.createdBy,
      createdAt: group.createdAt.toISOString(),
      members: group.members.map((m) => ({
        userId: m.userId,
        name: m.user.name ?? 'Sin nombre',
        role: m.role,
        joinedAt: m.joinedAt.toISOString(),
      })),
    };
  }

  // ---------- group lifecycle ----------

  async create(actingUserId: string, input: CreateGroupInput) {
    return this.prisma.$transaction(async (tx) => {
      const g = await tx.group.create({
        data: {
          name: input.name.trim(),
          kind: input.kind ?? GroupKind.FAMILY,
          currency: input.currency ?? 'USD',
          createdBy: actingUserId,
        },
      });
      await tx.groupMember.create({
        data: { groupId: g.id, userId: actingUserId, role: GroupRole.OWNER },
      });
      return g;
    });
  }

  async remove(actingUserId: string, groupId: string) {
    await this.assertRole(actingUserId, groupId, [GroupRole.OWNER]);
    await this.prisma.group.delete({ where: { id: groupId } });
    return { ok: true };
  }

  // ---------- members ----------

  async addMember(actingUserId: string, groupId: string, input: AddMemberInput) {
    await this.assertRole(actingUserId, groupId, [GroupRole.OWNER, GroupRole.ADMIN]);

    let userId = input.userId;
    if (!userId) {
      if (!input.name) {
        throw new ConflictException('Necesito name o userId para crear el miembro');
      }
      const created = await this.prisma.user.create({
        data: { name: input.name.trim() },
      });
      userId = created.id;
    }

    try {
      const member = await this.prisma.groupMember.create({
        data: {
          groupId,
          userId,
          role: input.role ?? GroupRole.MEMBER,
        },
        include: { user: { select: { id: true, name: true } } },
      });
      return {
        userId: member.userId,
        name: member.user.name ?? 'Sin nombre',
        role: member.role,
        joinedAt: member.joinedAt.toISOString(),
      };
    } catch (err: any) {
      if (err.code === 'P2002') {
        throw new ConflictException('Ese usuario ya es miembro del grupo');
      }
      throw err;
    }
  }

  async removeMember(actingUserId: string, groupId: string, targetUserId: string) {
    // OWNER no puede salir mediante este endpoint; debe transferir ownership o borrar el grupo.
    await this.assertRole(actingUserId, groupId, [GroupRole.OWNER, GroupRole.ADMIN]);
    const target = await this.prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId: targetUserId } },
    });
    if (!target) throw new NotFoundException('Miembro no encontrado');
    if (target.role === GroupRole.OWNER) {
      throw new ForbiddenException('No se puede quitar al OWNER directamente. Transfiere ownership primero.');
    }
    await this.prisma.groupMember.delete({
      where: { groupId_userId: { groupId, userId: targetUserId } },
    });
    return { ok: true };
  }

  async changeRole(
    actingUserId: string,
    groupId: string,
    targetUserId: string,
    newRole: GroupRole,
  ) {
    await this.assertRole(actingUserId, groupId, [GroupRole.OWNER, GroupRole.ADMIN]);
    if (newRole === GroupRole.OWNER && actingUserId !== targetUserId) {
      // Transferencia de ownership: solo el OWNER actual puede hacerlo
      const me = await this.getMembership(actingUserId, groupId);
      if (me.role !== GroupRole.OWNER) {
        throw new ForbiddenException('Solo el OWNER puede transferir ownership');
      }
      return this.prisma.$transaction(async (tx) => {
        await tx.groupMember.update({
          where: { groupId_userId: { groupId, userId: actingUserId } },
          data: { role: GroupRole.ADMIN },
        });
        const updated = await tx.groupMember.update({
          where: { groupId_userId: { groupId, userId: targetUserId } },
          data: { role: GroupRole.OWNER },
        });
        return updated;
      });
    }
    return this.prisma.groupMember.update({
      where: { groupId_userId: { groupId, userId: targetUserId } },
      data: { role: newRole },
    });
  }

  async leave(actingUserId: string, groupId: string) {
    const me = await this.getMembership(actingUserId, groupId);
    if (me.role === GroupRole.OWNER) {
      throw new ForbiddenException('OWNER no puede salir; transfiere ownership o borra el grupo.');
    }
    await this.prisma.groupMember.delete({
      where: { groupId_userId: { groupId, userId: actingUserId } },
    });
    return { ok: true };
  }

  // ---------- analytics ----------

  async summary(actingUserId: string, groupId: string) {
    await this.assertMember(actingUserId, groupId);

    const grouped = await this.prisma.transaction.groupBy({
      by: ['kind'],
      where: { groupId },
      _sum: { amount: true },
      _count: { _all: true },
    });

    const totals = { income: 0, expense: 0, investment: 0, billPayment: 0 };
    let totalCount = 0;
    for (const g of grouped) {
      totalCount += g._count._all;
      const amount = Number(g._sum.amount ?? 0);
      if (g.kind === TransactionKind.INCOME) totals.income = amount;
      if (g.kind === TransactionKind.EXPENSE) totals.expense = amount;
      if (g.kind === TransactionKind.INVESTMENT) totals.investment = amount;
      if (g.kind === TransactionKind.BILL_PAYMENT) totals.billPayment = amount;
    }
    const balance = totals.income - totals.expense - totals.investment - totals.billPayment;

    const byMember = await this.prisma.transaction.groupBy({
      by: ['userId'],
      where: { groupId },
      _sum: { amount: true },
      _count: { _all: true },
    });
    const memberInfo = await this.prisma.user.findMany({
      where: { id: { in: byMember.map((m) => m.userId) } },
      select: { id: true, name: true },
    });
    const memberMap = new Map(memberInfo.map((u) => [u.id, u.name]));

    return {
      totals: {
        income: round2(totals.income),
        expense: round2(totals.expense),
        investment: round2(totals.investment),
        billPayment: round2(totals.billPayment),
        balance: round2(balance),
      },
      transactionCount: totalCount,
      perMember: byMember.map((m) => ({
        userId: m.userId,
        name: memberMap.get(m.userId) ?? 'Desconocido',
        total: round2(Number(m._sum.amount ?? 0)),
        count: m._count._all,
      })).sort((a, b) => b.total - a.total),
    };
  }

  async transactions(actingUserId: string, groupId: string, limit = 50) {
    await this.assertMember(actingUserId, groupId);
    const rows = await this.prisma.transaction.findMany({
      where: { groupId },
      orderBy: { occurredAt: 'desc' },
      take: Math.min(limit, 200),
      include: { user: { select: { name: true } } },
    });
    return rows.map((t) => ({
      id: t.id,
      kind: t.kind,
      amount: Number(t.amount),
      currency: t.currency,
      category: t.category,
      merchant: t.merchant,
      description: t.description,
      occurredAt: t.occurredAt.toISOString(),
      byUser: t.user.name ?? 'Sin nombre',
      byUserId: t.userId,
      rawMessage: t.rawMessage,
    }));
  }

  // ---------- helpers ----------

  async assertMember(userId: string, groupId: string) {
    const m = await this.prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId } },
    });
    if (!m) throw new ForbiddenException('No eres miembro de este grupo');
    return m;
  }

  private async getMembership(userId: string, groupId: string) {
    return this.assertMember(userId, groupId);
  }

  private async assertRole(userId: string, groupId: string, allowed: GroupRole[]) {
    const m = await this.getMembership(userId, groupId);
    if (!allowed.includes(m.role)) {
      throw new ForbiddenException(`Tu rol (${m.role}) no permite esta acción`);
    }
    return m;
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
