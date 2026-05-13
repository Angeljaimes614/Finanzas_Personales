import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { LoggerModule } from 'nestjs-pino';

import { validateEnv } from './common/env.validation';
import { CommonModule } from './common/common.module';
import { AppCacheModule } from './common/cache.module';
import { EventsModule } from './events/events.module';
import { QueuesModule } from './queues/queues.module';
import { HealthModule } from './health/health.module';

import { PrismaModule } from './prisma/prisma.module';
import { GeminiModule } from './gemini/gemini.module';
import { MessagesModule } from './messages/messages.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { DebtsModule } from './debts/debts.module';
import { MemoryModule } from './memory/memory.module';
import { AdvisorModule } from './advisor/advisor.module';
import { TrackedItemsModule } from './tracked-items/tracked-items.module';
import { GamificationModule } from './gamification/gamification.module';
import { GroupsModule } from './groups/groups.module';
import { AuthModule } from './auth/auth.module';
import { AuditModule } from './audit/audit.module';
import { AdminModule } from './admin/admin.module';
import { CategoriesModule } from './categories/categories.module';
import { AccountsModule } from './accounts/accounts.module';
import { SubscriptionsModule } from './subscriptions/subscriptions.module';
import { RemindersModule } from './reminders/reminders.module';
import { GoalsModule } from './goals/goals.module';
import { ChatsModule } from './chats/chats.module';
import { TransactionsModule } from './transactions/transactions.module';
import { UsersModule } from './users/users.module';
import { AiModule } from './ai/ai.module';
import { UploadsModule } from './uploads/uploads.module';
import { WebhooksModule } from './webhooks/webhooks.module';
import { NotificationsModule } from './notifications/notifications.module';
import { ReportsModule } from './reports/reports.module';
import { PlansModule } from './plans/plans.module';
import { ScheduleModule } from '@nestjs/schedule';
import { JwtAuthGuard } from './auth/guards/jwt-auth.guard';
import { RolesGuard } from './auth/guards/roles.guard';
import { HealthController } from './health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (cfg: ConfigService) => {
        const isDev = cfg.get<string>('NODE_ENV', 'development') === 'development';
        return {
          pinoHttp: {
            level: isDev ? 'debug' : 'info',
            transport: isDev
              ? { target: 'pino-pretty', options: { singleLine: true, colorize: true, translateTime: 'HH:MM:ss.l' } }
              : undefined,
            autoLogging: { ignore: (req: any) => /^\/(health|auth\/dev-login)/.test(req.url) },
            customLogLevel: (req: any, res: any, err: any) => {
              if (err || res.statusCode >= 500) return 'error';
              if (res.statusCode >= 400) return 'warn';
              return 'info';
            },
            redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
          },
        };
      },
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (cfg: ConfigService) => [
        {
          name: 'default',
          ttl: 60_000,
          limit: Number(cfg.get<string>('THROTTLE_GLOBAL_LIMIT', '120')),
        },
      ],
    }),
    CommonModule,
    AppCacheModule,
    EventsModule,
    PrismaModule,
    AuditModule,
    AuthModule,
    GeminiModule,
    MemoryModule,
    TrackedItemsModule,
    GamificationModule,
    GroupsModule,
    MessagesModule,
    AnalyticsModule,
    DebtsModule,
    AdvisorModule,
    AdminModule,
    CategoriesModule,
    AccountsModule,
    SubscriptionsModule,
    RemindersModule,
    GoalsModule,
    ChatsModule,
    TransactionsModule,
    UsersModule,
    AiModule,
    UploadsModule,
    WebhooksModule,
    ScheduleModule.forRoot(),
    NotificationsModule,
    ReportsModule,
    PlansModule,
    QueuesModule,
    HealthModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
