import { Injectable, Logger } from '@nestjs/common';
import { Notification } from '@prisma/client';
import { NotificationChannel, Recipient, SendResult } from './notification.channel';

/**
 * Canal EMAIL.
 *
 * STUB hoy. Para activar: integrar SendGrid, Resend, AWS SES o SMTP.
 * Recomendado: Resend (más moderno y simple).
 *
 *   import { Resend } from 'resend';
 *   const resend = new Resend(process.env.RESEND_API_KEY);
 *   await resend.emails.send({ from, to, subject: title, html: body });
 */
@Injectable()
export class EmailChannel implements NotificationChannel {
  readonly name = 'EMAIL';
  private readonly logger = new Logger(EmailChannel.name);

  async send(notification: Notification, recipient: Recipient): Promise<SendResult> {
    if (!recipient.email) {
      return { ok: false, error: 'sin email asociado al usuario' };
    }
    this.logger.log(
      `[STUB Email → ${recipient.email}] "${notification.title}" — ${notification.body.slice(0, 100)}`,
    );
    return { ok: true, externalId: 'stub-email-' + Date.now() };
  }
}
