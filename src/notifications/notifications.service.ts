import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  NotificationChannel as ChannelEnum,
  NotificationStatus,
  NotificationType,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationChannel } from './channels/notification.channel';
import { InAppChannel } from './channels/in-app.channel';
import { WhatsAppChannel } from './channels/whatsapp.channel';
import { EmailChannel } from './channels/email.channel';
import { PushChannel } from './channels/push.channel';

export interface SendNotificationInput {
  userId: string;
  channel: ChannelEnum;
  type: NotificationType;
  title: string;
  body: string;
  payload?: Prisma.InputJsonValue;
  scheduledAt?: Date;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private readonly channels: Record<ChannelEnum, NotificationChannel>;

  constructor(
    private readonly prisma: PrismaService,
    inApp: InAppChannel,
    whatsapp: WhatsAppChannel,
    email: EmailChannel,
    push: PushChannel,
  ) {
    this.channels = {
      [ChannelEnum.IN_APP]: inApp,
      [ChannelEnum.WHATSAPP]: whatsapp,
      [ChannelEnum.EMAIL]: email,
      [ChannelEnum.PUSH]: push,
    };
  }

  /**
   * Crea Notification en DB y dispara el canal correspondiente.
   * Si scheduledAt está en el futuro, queda como PENDING y un scheduler la levantará.
   */
  async send(input: SendNotificationInput) {
    const now = new Date();
    const isImmediate = !input.scheduledAt || input.scheduledAt <= now;

    const notif = await this.prisma.notification.create({
      data: {
        userId: input.userId,
        channel: input.channel,
        type: input.type,
        title: input.title,
        body: input.body,
        payload: input.payload ?? Prisma.JsonNull,
        status: isImmediate ? NotificationStatus.PENDING : NotificationStatus.PENDING,
        scheduledAt: input.scheduledAt ?? null,
      },
    });

    if (isImmediate) {
      await this.dispatch(notif.id);
    }
    return notif;
  }

  /** Envía una notification existente (la marca SENT o FAILED). */
  async dispatch(notificationId: string) {
    const notif = await this.prisma.notification.findUnique({
      where: { id: notificationId },
    });
    if (!notif) throw new NotFoundException();
    if (notif.status === NotificationStatus.SENT || notif.status === NotificationStatus.READ) {
      return notif;
    }

    const user = await this.prisma.user.findUnique({
      where: { id: notif.userId },
      select: { id: true, email: true, phone: true, name: true, pushToken: true },
    });
    if (!user) {
      return this.markFailed(notif.id, 'user not found');
    }

    const channel = this.channels[notif.channel];
    if (!channel) return this.markFailed(notif.id, `channel ${notif.channel} no implementado`);

    try {
      const result = await channel.send(notif, {
        userId: user.id,
        email: user.email,
        phone: user.phone,
        name: user.name,
        pushToken: user.pushToken,
      });
      if (result.ok) {
        return this.prisma.notification.update({
          where: { id: notif.id },
          data: {
            status: NotificationStatus.SENT,
            sentAt: new Date(),
            payload: result.externalId ? ({
              ...(notif.payload as object ?? {}),
              externalId: result.externalId,
            } as Prisma.InputJsonValue) : (notif.payload as Prisma.InputJsonValue ?? Prisma.JsonNull),
          },
        });
      }
      return this.markFailed(notif.id, result.error || 'unknown error');
    } catch (err) {
      this.logger.error(`Notification dispatch error: ${(err as Error).message}`);
      return this.markFailed(notif.id, (err as Error).message);
    }
  }

  private markFailed(id: string, errorMessage: string) {
    return this.prisma.notification.update({
      where: { id },
      data: { status: NotificationStatus.FAILED, errorMessage },
    });
  }

  // ---------- consumer-facing ----------

  async list(userId: string, opts: { limit?: number; onlyUnread?: boolean } = {}) {
    const rows = await this.prisma.notification.findMany({
      where: {
        userId,
        ...(opts.onlyUnread ? { status: { in: [NotificationStatus.SENT, NotificationStatus.PENDING] } } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: Math.min(opts.limit ?? 50, 200),
    });
    return rows.map((n) => ({
      id: n.id,
      channel: n.channel,
      type: n.type,
      title: n.title,
      body: n.body,
      status: n.status,
      sentAt: n.sentAt?.toISOString() ?? null,
      readAt: n.readAt?.toISOString() ?? null,
      createdAt: n.createdAt.toISOString(),
      payload: n.payload,
    }));
  }

  async unreadCount(userId: string) {
    return this.prisma.notification.count({
      where: {
        userId,
        status: { in: [NotificationStatus.SENT, NotificationStatus.PENDING] },
        readAt: null,
      },
    });
  }

  async markRead(userId: string, id: string) {
    const n = await this.prisma.notification.findUnique({ where: { id } });
    if (!n) throw new NotFoundException();
    if (n.userId !== userId) throw new ForbiddenException();
    return this.prisma.notification.update({
      where: { id },
      data: { readAt: new Date(), status: NotificationStatus.READ },
    });
  }

  async markDismissed(userId: string, id: string) {
    const n = await this.prisma.notification.findUnique({ where: { id } });
    if (!n) throw new NotFoundException();
    if (n.userId !== userId) throw new ForbiddenException();
    return this.prisma.notification.update({
      where: { id },
      data: { status: NotificationStatus.DISMISSED, readAt: new Date() },
    });
  }

  async markAllRead(userId: string) {
    const r = await this.prisma.notification.updateMany({
      where: {
        userId,
        readAt: null,
        status: { in: [NotificationStatus.SENT, NotificationStatus.PENDING] },
      },
      data: { readAt: new Date(), status: NotificationStatus.READ },
    });
    return { marked: r.count };
  }
}
