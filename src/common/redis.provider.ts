import { Provider } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

export const REDIS_CLIENT = 'REDIS_CLIENT';

/**
 * Conexión Redis singleton, reutilizable por cache, queues, etc.
 * BullMQ requiere maxRetriesPerRequest = null en su conexión, así que ese
 * lo creamos aparte; éste es para uso genérico (pub/sub, cache manual, etc.).
 */
export const RedisProvider: Provider = {
  provide: REDIS_CLIENT,
  inject: [ConfigService],
  useFactory: (config: ConfigService) => {
    const url = config.get<string>('REDIS_URL', 'redis://localhost:6379');
    return new Redis(url, { lazyConnect: false });
  },
};

export function parseRedisUrl(url: string): { host: string; port: number; password?: string; db: number } {
  const u = new URL(url);
  return {
    host: u.hostname,
    port: u.port ? Number(u.port) : 6379,
    password: u.password || undefined,
    db: u.pathname && u.pathname !== '/' ? Number(u.pathname.slice(1)) : 0,
  };
}
