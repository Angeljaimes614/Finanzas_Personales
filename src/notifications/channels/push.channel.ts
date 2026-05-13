import { Injectable, Logger } from '@nestjs/common';
import { Notification } from '@prisma/client';
import { NotificationChannel, Recipient, SendResult } from './notification.channel';
import { FirebaseAdminProvider } from '../firebase-admin.provider';

/**
 * Canal PUSH vía Firebase Cloud Messaging (FCM).
 *
 * El cliente Android sube su FCM token con POST /users/me/push-token. Aquí lo
 * leemos del Recipient (NotificationsService lo inyecta desde User.pushToken).
 *
 * Si firebase-admin no está configurado (faltan credenciales), degradamos a
 * un log y reportamos el error en el SendResult sin reventar el dispatch.
 */
@Injectable()
export class PushChannel implements NotificationChannel {
  readonly name = 'PUSH';
  private readonly logger = new Logger(PushChannel.name);

  constructor(private readonly fb: FirebaseAdminProvider) {}

  async send(notification: Notification, recipient: Recipient): Promise<SendResult> {
    if (!recipient.pushToken) {
      return { ok: false, error: 'sin push token registrado' };
    }
    const messaging = this.fb.messaging();
    if (!messaging) {
      return { ok: false, error: `firebase-admin no inicializado (${this.fb.getInitError() ?? 'sin credenciales'})` };
    }

    try {
      const messageId = await messaging.send({
        token: recipient.pushToken,
        notification: {
          title: notification.title,
          body: notification.body,
        },
        data: {
          notificationId: notification.id,
          type: notification.type,
        },
        android: {
          priority: 'high',
          notification: {
            channelId: 'general',
          },
        },
      });
      return { ok: true, externalId: messageId };
    } catch (err) {
      const e = err as { code?: string; message?: string };
      this.logger.warn(
        `FCM send falló para ${recipient.userId} (${e.code ?? 'unknown'}): ${e.message ?? err}`,
      );
      return { ok: false, error: e.message ?? 'error desconocido' };
    }
  }
}
