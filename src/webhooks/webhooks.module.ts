import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { Q } from '../queues/queue.constants';
import { WhatsAppController } from './whatsapp.controller';

@Module({
  imports: [BullModule.registerQueue({ name: Q.MESSAGES })],
  controllers: [WhatsAppController],
})
export class WebhooksModule {}
