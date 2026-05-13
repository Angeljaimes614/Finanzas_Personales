import { Injectable } from '@nestjs/common';
import { Notification } from '@prisma/client';
import { NotificationChannel, Recipient, SendResult } from './notification.channel';

/**
 * Canal IN-APP: real, no requiere infra externa.
 * El registro de Notification YA está creado por NotificationsService;
 * este canal solo confirma "enviado" (el cliente la lee vía GET /notifications).
 */
@Injectable()
export class InAppChannel implements NotificationChannel {
  readonly name = 'IN_APP';

  async send(_notification: Notification, _recipient: Recipient): Promise<SendResult> {
    // Nada que hacer aquí: el cliente la consulta cuando entra al chat/dashboard.
    return { ok: true, externalId: null };
  }
}
