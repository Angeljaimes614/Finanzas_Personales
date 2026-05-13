import { Global, Module } from '@nestjs/common';
import { CacheModule } from '@nestjs/cache-manager';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { redisStore } from 'cache-manager-ioredis-yet';
import { parseRedisUrl } from './redis.provider';

@Global()
@Module({
  imports: [
    CacheModule.registerAsync({
      isGlobal: true,
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: async (config: ConfigService) => {
        const url = config.get<string>('REDIS_URL', 'redis://localhost:6379');
        const { host, port, password, db } = parseRedisUrl(url);
        return {
          store: await redisStore({
            host,
            port,
            password,
            db,
            ttl: 60_000, // ms — default TTL si no se especifica
          }),
        };
      },
    }),
  ],
  exports: [CacheModule],
})
export class AppCacheModule {}
