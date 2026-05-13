import { Inject, Injectable, Logger } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { OnEvent } from '@nestjs/event-emitter';
import { EVT, TxCreatedPayload, DebtCreatedPayload } from '../events.constants';

/**
 * Invalida cache de analytics cuando cambian datos del usuario.
 * Sin esto, después de registrar un gasto el usuario vería el dashboard cacheado y "no pasa nada"
 * hasta que expire el TTL. Invalidamos en eventos relevantes.
 */
@Injectable()
export class CacheInvalidationListener {
  private readonly logger = new Logger(CacheInvalidationListener.name);

  constructor(@Inject(CACHE_MANAGER) private readonly cache: Cache) {}

  @OnEvent(EVT.TX_CREATED, { async: true })
  async onTxCreated(payload: TxCreatedPayload) {
    await this.invalidateUser(payload.userId);
  }

  @OnEvent(EVT.DEBT_CREATED, { async: true })
  async onDebtCreated(payload: DebtCreatedPayload) {
    await this.invalidateUser(payload.userId);
  }

  private async invalidateUser(userId: string) {
    const keys = [
      `analytics:summary:${userId}`,
      `analytics:by-category:${userId}`,
      `analytics:trend:${userId}`,
      `analytics:heatmap:${userId}`,
      `analytics:insights:${userId}`,
      `advisor:weekly:${userId}`,
      `advisor:monthly:${userId}`,
      `advisor:patterns:${userId}`,
      `advisor:forecast:${userId}`,
    ];
    await Promise.all(keys.map((k) => this.cache.del(k).catch(() => null)));
    this.logger.debug(`cache invalidated for user=${userId.slice(0, 8)}`);
  }
}
