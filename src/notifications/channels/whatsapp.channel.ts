import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Notification } from '@prisma/client';
import { NotificationChannel, Recipient, SendResult } from './notification.channel';

/**
 * Canal WhatsApp.
 *
 * STUB hoy: si WHATSAPP_PHONE_ID y WHATSAPP_ACCESS_TOKEN están en .env,
 * intenta enviar vía Meta Cloud API. Si no, solo loguea y marca SENT.
 *
 * Para activar producción real:
 *   1. Crear app en Meta for Developers, configurar phone number business.
 *   2. Setear en .env:
 *      WHATSAPP_PHONE_ID=...
 *      WHATSAPP_ACCESS_TOKEN=...
 *   3. Listo. Este código ya hace la llamada correcta.
 */
@Injectable()
export class WhatsAppChannel implements NotificationChannel {
  readonly name = 'WHATSAPP';
  private readonly logger = new Logger(WhatsAppChannel.name);
  private readonly phoneId: string | undefined;
  private readonly accessToken: string | undefined;

  constructor(config: ConfigService) {
    this.phoneId = config.get<string>('WHATSAPP_PHONE_ID') || undefined;
    this.accessToken = config.get<string>('WHATSAPP_ACCESS_TOKEN') || undefined;
  }

  async send(notification: Notification, recipient: Recipient): Promise<SendResult> {
    if (!recipient.phone) {
      return { ok: false, error: 'sin teléfono asociado al usuario' };
    }

    // Modo stub: sin credenciales reales
    if (!this.phoneId || !this.accessToken) {
      this.logger.log(
        `[STUB WhatsApp → ${recipient.phone}] "${notification.title}" — ${notification.body.slice(0, 100)}`,
      );
      return { ok: true, externalId: 'stub-' + Date.now() };
    }

    // Real: Meta Cloud API
    try {
      const url = `https://graph.facebook.com/v21.0/${this.phoneId}/messages`;
      const resp = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.accessToken}`,
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: recipient.phone.replace(/^\+/, ''),
          type: 'text',
          text: { body: `*${notification.title}*\n\n${notification.body}` },
        }),
      });
      if (!resp.ok) {
        const errText = await resp.text();
        return { ok: false, error: `Meta API ${resp.status}: ${errText.slice(0, 200)}` };
      }
      const data = (await resp.json()) as { messages?: Array<{ id?: string }> };
      return { ok: true, externalId: data.messages?.[0]?.id ?? null };
    } catch (err) {
      return { ok: false, error: (err as Error).message };
    }
  }
}
