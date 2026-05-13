import { Global, Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { parseRedisUrl } from '../common/redis.provider';
import { Q } from './queue.constants';
import { MessagesProcessor } from './messages.processor';
import { MessagesModule } from '../messages/messages.module';
import { QueuesController } from './queues.controller';

@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const url = config.get<string>('REDIS_URL', 'redis://localhost:6379');
        const { host, port, password, db } = parseRedisUrl(url);
        return {
          connection: { host, port, password, db, maxRetriesPerRequest: null },
        };
      },
    }),
    BullModule.registerQueue({ name: Q.MESSAGES }),
    MessagesModule,
  ],
  controllers: [QueuesController],
  providers: [MessagesProcessor],
  exports: [BullModule],
})
export class QueuesModule {}
