import { Module } from '@nestjs/common';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { NotificationsScheduler } from './notifications.scheduler';
import { AnomalyListener } from './anomaly.listener';
import { InAppChannel } from './channels/in-app.channel';
import { WhatsAppChannel } from './channels/whatsapp.channel';
import { EmailChannel } from './channels/email.channel';
import { PushChannel } from './channels/push.channel';
import { FirebaseAdminProvider } from './firebase-admin.provider';
import { AdvisorModule } from '../advisor/advisor.module';

@Module({
  imports: [AdvisorModule],
  controllers: [NotificationsController],
  providers: [
    NotificationsService,
    NotificationsScheduler,
    AnomalyListener,
    InAppChannel,
    WhatsAppChannel,
    EmailChannel,
    PushChannel,
    FirebaseAdminProvider,
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
