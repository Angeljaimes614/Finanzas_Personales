import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  NotificationChannel as ChannelEnum,
  NotificationStatus,
  NotificationType,
  ReminderStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from './notifications.service';
import { AdvisorService } from '../advisor/advisor.service';

@Injectable()
export class NotificationsScheduler {
  private readonly logger = new Logger(NotificationsScheduler.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly advisor: AdvisorService,
  ) {}

  /**
   * Cada minuto: busca recordatorios cuyo notifyAt ya pasó y crea notificación.
   * Marca el Reminder como DONE para no notificar dos veces.
   */
  @Cron(CronExpression.EVERY_MINUTE)
  async pollReminders() {
    const now = new Date();
    const due = await this.prisma.reminder.findMany({
      where: {
        status: ReminderStatus.PENDING,
        notifyAt: { lte: now },
      },
      take: 50,
    });
    if (due.length === 0) return;

    this.logger.log(`Procesando ${due.length} recordatorios vencidos`);
    for (const r of due) {
      try {
        await this.notifications.send({
          userId: r.userId,
          channel: ChannelEnum.IN_APP,
          type: NotificationType.REMINDER,
          title: `⏰ ${r.title}`,
          body: r.description ?? `Recordatorio: ${r.title}`,
          payload: { reminderId: r.id, dueAt: r.dueAt.toISOString() },
        });
        await this.prisma.reminder.update({
          where: { id: r.id },
          data: { status: ReminderStatus.DONE, completedAt: new Date() },
        });
      } catch (err) {
        this.logger.error(`Reminder ${r.id} fail: ${(err as Error).message}`);
      }
    }
  }

  /**
   * Lunes a las 9:00 AM: resumen semanal por usuario activo.
   * (Solo si el usuario tuvo actividad en los últimos 7 días.)
   */
  @Cron('0 9 * * 1')
  async weeklyDigest() {
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const activeUsers = await this.prisma.transaction.findMany({
      where: { createdAt: { gte: weekAgo } },
      distinct: ['userId'],
      select: { userId: true },
    });
    this.logger.log(`Generando resumen semanal para ${activeUsers.length} usuarios`);

    for (const { userId } of activeUsers) {
      try {
        const report = await this.advisor.weekly(userId);
        const summary = (report as any).report?.summary || (report as any).summary || 'Resumen semanal listo';
        await this.notifications.send({
          userId,
          channel: ChannelEnum.IN_APP,
          type: NotificationType.SUMMARY,
          title: '📅 Tu resumen semanal',
          body: summary,
          payload: { kind: 'weekly' },
        });
      } catch (err) {
        this.logger.warn(`Weekly digest fail user=${userId}: ${(err as Error).message}`);
      }
    }
  }

  /** Día 1 de cada mes a las 9:00 AM: resumen mensual. */
  @Cron('0 9 1 * *')
  async monthlyDigest() {
    const monthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const activeUsers = await this.prisma.transaction.findMany({
      where: { createdAt: { gte: monthAgo } },
      distinct: ['userId'],
      select: { userId: true },
    });
    this.logger.log(`Generando resumen mensual para ${activeUsers.length} usuarios`);

    for (const { userId } of activeUsers) {
      try {
        const report = await this.advisor.monthly(userId);
        const summary = (report as any).report?.summary || (report as any).summary || 'Resumen mensual listo';
        await this.notifications.send({
          userId,
          channel: ChannelEnum.IN_APP,
          type: NotificationType.SUMMARY,
          title: '🗓️ Tu resumen mensual',
          body: summary,
          payload: { kind: 'monthly' },
        });
      } catch (err) {
        this.logger.warn(`Monthly digest fail user=${userId}: ${(err as Error).message}`);
      }
    }
  }
}
