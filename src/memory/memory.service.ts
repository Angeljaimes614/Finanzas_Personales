import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';

export interface MemoryFact {
  key: string;
  value: string;
}

@Injectable()
export class MemoryService {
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

  async list(userId: string) {
    const rows = await this.prisma.userMemory.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
    });
    return rows.map((r) => ({
      key: r.key,
      value: r.value,
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  async remember(userId: string, facts: MemoryFact[]) {
    if (facts.length === 0) return;
    await this.prisma.$transaction(
      facts.map((f) =>
        this.prisma.userMemory.upsert({
          where: { userId_key: { userId, key: f.key } },
          create: { userId, key: f.key, value: f.value },
          update: { value: f.value },
        }),
      ),
    );
  }

  async forget(userId: string, key: string) {
    return this.prisma.userMemory.deleteMany({ where: { userId, key } });
  }

  async clear(userId: string) {
    return this.prisma.userMemory.deleteMany({ where: { userId } });
  }
}
