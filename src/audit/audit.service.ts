import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface AuditEvent {
  action: string;
  status?: 'ok' | 'fail';
  userId?: string;
  resource?: string;
  ip?: string;
  userAgent?: string;
  metadata?: Prisma.InputJsonValue;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async log(event: AuditEvent) {
    try {
      await this.prisma.auditLog.create({
        data: {
          action: event.action,
          status: event.status ?? 'ok',
          userId: event.userId ?? null,
          resource: event.resource ?? null,
          ip: event.ip ?? null,
          userAgent: event.userAgent ?? null,
          metadata: event.metadata ?? Prisma.JsonNull,
        },
      });
    } catch (err) {
      this.logger.warn(`No se pudo escribir audit log: ${(err as Error).message}`);
    }
  }

  async recent(limit = 100, action?: string) {
    return this.prisma.auditLog.findMany({
      where: action ? { action } : undefined,
      orderBy: { createdAt: 'desc' },
      take: Math.min(limit, 500),
      include: { user: { select: { id: true, email: true, name: true } } },
    });
  }
}
