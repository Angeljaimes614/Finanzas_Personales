import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { EVT, TxCreatedPayload, DebtCreatedPayload, TrackedItemPayload } from '../events.constants';

/**
 * Listener de demostración del event bus.
 * Cuando una transacción / deuda / item se crea, este listener escucha y registra.
 *
 * En el flujo actual, la lógica de gamificación sigue ejecutándose síncronamente
 * dentro de MessagesService.handle() (más rápido y consistente para tests).
 * Este listener es la BASE para mover gamificación a procesamiento async en el futuro:
 * cuando WhatsApp webhooks lleguen, el handler responde 200 inmediatamente y la
 * gamificación + analytics + insights cache invalidation corren via eventos.
 */
@Injectable()
export class GamificationListener {
  private readonly logger = new Logger(GamificationListener.name);

  @OnEvent(EVT.TX_CREATED, { async: true })
  onTxCreated(payload: TxCreatedPayload) {
    this.logger.debug(`[event] tx.created user=${payload.userId.slice(0, 8)} kind=${payload.kind} amount=${payload.amount}`);
  }

  @OnEvent(EVT.DEBT_CREATED, { async: true })
  onDebtCreated(payload: DebtCreatedPayload) {
    this.logger.debug(`[event] debt.created user=${payload.userId.slice(0, 8)} ${payload.direction} ${payload.amount} con ${payload.counterparty}`);
  }

  @OnEvent(EVT.TRACKED_ITEM_CREATED, { async: true })
  onItemCreated(payload: TrackedItemPayload) {
    this.logger.debug(`[event] item.created user=${payload.userId.slice(0, 8)} ${payload.kind} "${payload.name}"`);
  }

  @OnEvent(EVT.TRACKED_ITEM_COMPLETED, { async: true })
  onItemCompleted(payload: TrackedItemPayload) {
    this.logger.log(`🎉 [event] item.completed user=${payload.userId.slice(0, 8)} "${payload.name}"`);
  }
}
