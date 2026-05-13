import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  NotificationChannel as ChannelEnum,
  NotificationType,
  TransactionKind,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from './notifications.service';
import { EVT, TxCreatedPayload } from '../events/events.constants';

/**
 * Detector simple de anomalías de gasto.
 * Cuando se crea una transaction de tipo EXPENSE, compara con el PROMEDIO
 * de los últimos 30 días en la misma categoría. Si la nueva es >2x el promedio
 * y existe al menos 3 transacciones de referencia, dispara una notificación.
 *
 * Algoritmo simple, no ML — pero útil. Mejorable en el futuro con z-score.
 */
@Injectable()
export class AnomalyListener {
  private readonly logger = new Logger(AnomalyListener.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  @OnEvent(EVT.TX_CREATED, { async: true })
  async onTxCreated(payload: TxCreatedPayload) {
    // payload.kind puede venir como 'expense' (desde IA) o 'EXPENSE' (desde TransactionsService)
    if (String(payload.kind).toLowerCase() !== 'expense') return;
    if (payload.amount < 50) return; // ignorar micro-gastos

    try {
      const tx = await this.prisma.transaction.findUnique({ where: { id: payload.transactionId } });
      if (!tx || !tx.category) return;

      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const recent = await this.prisma.transaction.findMany({
        where: {
          userId: tx.userId,
          kind: TransactionKind.EXPENSE,
          category: tx.category,
          occurredAt: { gte: thirtyDaysAgo, lt: tx.occurredAt },
        },
        select: { amount: true },
      });

      if (recent.length < 3) return; // pocos datos para juzgar
      const sum = recent.reduce((s, r) => s + Number(r.amount), 0);
      const avg = sum / recent.length;
      const ratio = payload.amount / avg;

      if (ratio >= 2 && payload.amount > avg + 30) {
        await this.notifications.send({
          userId: payload.userId,
          channel: ChannelEnum.IN_APP,
          type: NotificationType.ALERT,
          title: `⚠️ Gasto inusual en ${tx.category}`,
          body: `Acabas de registrar $${payload.amount.toFixed(2)} en ${tx.category}. Tu promedio de los últimos 30 días en esa categoría es $${avg.toFixed(2)} — este gasto es ${ratio.toFixed(1)}× más alto.`,
          payload: {
            transactionId: tx.id,
            category: tx.category,
            amount: payload.amount,
            avg30d: avg,
            ratio,
          },
        });
        this.logger.log(
          `Anomaly: user=${payload.userId.slice(0, 8)} ${tx.category} $${payload.amount} (avg=$${avg.toFixed(2)}, ${ratio.toFixed(1)}x)`,
        );
      }
    } catch (err) {
      this.logger.warn(`Anomaly check fail: ${(err as Error).message}`);
    }
  }
}
