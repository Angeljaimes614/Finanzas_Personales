import { Notification } from '@prisma/client';

/**
 * Contrato que cada canal de notificación implementa.
 *
 * Implementaciones:
 *   - InAppChannel: real (solo marca SENT en DB; el cliente lee via /notifications)
 *   - WhatsAppChannel: stub (logs). Swap por Meta Cloud API / Twilio cuando haya credenciales.
 *   - EmailChannel: stub. Swap por SendGrid/Resend/SMTP.
 *   - PushChannel: stub. Swap por FCM/APNs.
 */
export interface NotificationChannel {
  readonly name: string;
  send(notification: Notification, recipient: Recipient): Promise<SendResult>;
}

export interface Recipient {
  userId: string;
  email?: string | null;
  phone?: string | null;
  /** Token de push si aplica (no implementado aún) */
  pushToken?: string | null;
  name?: string | null;
}

export interface SendResult {
  ok: boolean;
  /** ID externo del proveedor (Twilio SID, SendGrid msgId, etc.). null si stub. */
  externalId?: string | null;
  error?: string;
}
