import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ReminderKind, ReminderStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

interface CreateRemInput {
  title: string;
  description?: string;
  dueAt: string;
  notifyAt?: string;
  kind?: ReminderKind;
  subscriptionId?: string;
  goalId?: string;
  recurrence?: string;
}

@Injectable()
export class RemindersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string, status?: ReminderStatus) {
    const rows = await this.prisma.reminder.findMany({
      where: { userId, ...(status ? { status } : {}) },
      orderBy: { dueAt: 'asc' },
      include: {
        subscription: { select: { id: true, name: true } },
        goal: { select: { id: true, name: true } },
      },
    });
    return rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      title: r.title,
      description: r.description,
      dueAt: r.dueAt.toISOString(),
      notifyAt: r.notifyAt.toISOString(),
      status: r.status,
      recurrence: r.recurrence,
      subscription: r.subscription,
      goal: r.goal,
      completedAt: r.completedAt?.toISOString() ?? null,
    }));
  }

  async upcoming(userId: string, days = 14) {
    const now = new Date();
    const until = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
    const rows = await this.prisma.reminder.findMany({
      where: { userId, status: ReminderStatus.PENDING, dueAt: { gte: now, lte: until } },
      orderBy: { dueAt: 'asc' },
    });
    return rows;
  }

  async create(userId: string, data: CreateRemInput) {
    const dueAt = new Date(data.dueAt);
    const notifyAt = data.notifyAt ? new Date(data.notifyAt) : dueAt;
    return this.prisma.reminder.create({
      data: {
        userId,
        title: data.title.trim(),
        description: data.description,
        dueAt,
        notifyAt,
        kind: data.kind ?? ReminderKind.GENERAL,
        subscriptionId: data.subscriptionId,
        goalId: data.goalId,
        recurrence: data.recurrence,
      },
    });
  }

  async update(userId: string, id: string, patch: Partial<{ title: string; description: string; dueAt: string; notifyAt: string; status: ReminderStatus }>) {
    const r = await this.prisma.reminder.findUnique({ where: { id } });
    if (!r) throw new NotFoundException();
    if (r.userId !== userId) throw new ForbiddenException();
    return this.prisma.reminder.update({
      where: { id },
      data: {
        ...patch,
        dueAt: patch.dueAt ? new Date(patch.dueAt) : undefined,
        notifyAt: patch.notifyAt ? new Date(patch.notifyAt) : undefined,
        completedAt: patch.status === ReminderStatus.DONE ? new Date() : undefined,
      },
    });
  }

  async remove(userId: string, id: string) {
    const r = await this.prisma.reminder.findUnique({ where: { id } });
    if (!r) throw new NotFoundException();
    if (r.userId !== userId) throw new ForbiddenException();
    await this.prisma.reminder.delete({ where: { id } });
    return { ok: true };
  }
}
