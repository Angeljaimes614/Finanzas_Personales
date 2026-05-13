import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { NotificationChannel as ChannelEnum, NotificationType } from '@prisma/client';
import { NotificationsService } from './notifications.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

interface TestNotificationBody {
  channel?: ChannelEnum;
  type?: NotificationType;
  title?: string;
  body?: string;
}

@ApiTags('notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list(@CurrentUser('id') userId: string, @Query('unread') unread?: string, @Query('limit') limit?: string) {
    return this.notifications.list(userId, {
      onlyUnread: unread === 'true' || unread === '1',
      limit: limit ? parseInt(limit, 10) : 50,
    });
  }

  @Get('unread-count')
  async unreadCount(@CurrentUser('id') userId: string) {
    const count = await this.notifications.unreadCount(userId);
    return { count };
  }

  @Post(':id/read')
  read(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.notifications.markRead(userId, id);
  }

  @Post(':id/dismiss')
  dismiss(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.notifications.markDismissed(userId, id);
  }

  @Post('mark-all-read')
  markAllRead(@CurrentUser('id') userId: string) {
    return this.notifications.markAllRead(userId);
  }

  /** Crear una notificación de prueba para el user actual. */
  @Post('test')
  test(@CurrentUser('id') userId: string, @Body() body: TestNotificationBody) {
    return this.notifications.send({
      userId,
      channel: body.channel ?? ChannelEnum.IN_APP,
      type: body.type ?? NotificationType.ALERT,
      title: body.title ?? 'Notificación de prueba',
      body: body.body ?? 'Esta es una notificación enviada manualmente desde /notifications/test',
    });
  }
}
