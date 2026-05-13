import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { GoalStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

interface CreateGoalInput {
  name: string;
  description?: string;
  targetAmount: number;
  currency?: string;
  targetDate?: string;
  icon?: string;
  color?: string;
  notes?: string;
}

@Injectable()
export class GoalsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string, status?: GoalStatus) {
    const rows = await this.prisma.goal.findMany({
      where: { userId, ...(status ? { status } : {}) },
      orderBy: [{ status: 'asc' }, { targetDate: 'asc' }],
    });
    return rows.map((g) => ({
      id: g.id,
      name: g.name,
      description: g.description,
      targetAmount: Number(g.targetAmount),
      currentAmount: Number(g.currentAmount),
      currency: g.currency,
      progress: Number(g.targetAmount) > 0 ? Number(g.currentAmount) / Number(g.targetAmount) : 0,
      remaining: Math.max(0, Number(g.targetAmount) - Number(g.currentAmount)),
      targetDate: g.targetDate?.toISOString() ?? null,
      status: g.status,
      icon: g.icon,
      color: g.color,
      notes: g.notes,
      achievedAt: g.achievedAt?.toISOString() ?? null,
    }));
  }

  async create(userId: string, data: CreateGoalInput) {
    return this.prisma.goal.create({
      data: {
        userId,
        name: data.name.trim(),
        description: data.description,
        targetAmount: new Prisma.Decimal(data.targetAmount),
        currency: data.currency ?? 'USD',
        targetDate: data.targetDate ? new Date(data.targetDate) : null,
        icon: data.icon,
        color: data.color,
        notes: data.notes,
      },
    });
  }

  async contribute(userId: string, id: string, amount: number) {
    const g = await this.prisma.goal.findUnique({ where: { id } });
    if (!g) throw new NotFoundException();
    if (g.userId !== userId) throw new ForbiddenException();
    const newCurrent = Number(g.currentAmount) + amount;
    const achieved = newCurrent >= Number(g.targetAmount);
    return this.prisma.goal.update({
      where: { id },
      data: {
        currentAmount: new Prisma.Decimal(newCurrent),
        status: achieved ? GoalStatus.ACHIEVED : g.status,
        achievedAt: achieved ? new Date() : g.achievedAt,
      },
    });
  }

  async update(userId: string, id: string, patch: Partial<CreateGoalInput & { status: GoalStatus }>) {
    const g = await this.prisma.goal.findUnique({ where: { id } });
    if (!g) throw new NotFoundException();
    if (g.userId !== userId) throw new ForbiddenException();
    return this.prisma.goal.update({
      where: { id },
      data: {
        ...patch,
        targetAmount: patch.targetAmount != null ? new Prisma.Decimal(patch.targetAmount) : undefined,
        targetDate: patch.targetDate ? new Date(patch.targetDate) : undefined,
      },
    });
  }

  async remove(userId: string, id: string) {
    const g = await this.prisma.goal.findUnique({ where: { id } });
    if (!g) throw new NotFoundException();
    if (g.userId !== userId) throw new ForbiddenException();
    await this.prisma.goal.delete({ where: { id } });
    return { ok: true };
  }
}
