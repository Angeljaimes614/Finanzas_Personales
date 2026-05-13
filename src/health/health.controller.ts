import { Controller, Get, Inject } from '@nestjs/common';
import {
  HealthCheck,
  HealthCheckService,
  PrismaHealthIndicator,
  HealthIndicatorResult,
  HealthIndicator,
} from '@nestjs/terminus';
import type Redis from 'ioredis';
import { Public } from '../auth/decorators/public.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { REDIS_CLIENT } from '../common/redis.provider';

import { Injectable } from '@nestjs/common';

@Injectable()
class RedisHealthIndicator extends HealthIndicator {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) { super(); }
  async check(key: string): Promise<HealthIndicatorResult> {
    try {
      const pong = await this.redis.ping();
      const ok = pong === 'PONG';
      return this.getStatus(key, ok, { ping: pong });
    } catch (err) {
      return this.getStatus(key, false, { error: (err as Error).message });
    }
  }
}

@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly prismaHealth: PrismaHealthIndicator,
    private readonly prisma: PrismaService,
    private readonly redisHealth: RedisHealthIndicator,
  ) {}

  /** Liveness: el proceso responde. Usado por orquestadores para reiniciar contenedor si no responde. */
  @Public()
  @Get('liveness')
  liveness() {
    return { status: 'alive', ts: new Date().toISOString() };
  }

  /** Readiness: el servicio está listo para tráfico (DB + Redis OK). */
  @Public()
  @Get('readiness')
  @HealthCheck()
  readiness() {
    return this.health.check([
      () => this.prismaHealth.pingCheck('database', this.prisma),
      () => this.redisHealth.check('redis'),
    ]);
  }
}

export { RedisHealthIndicator };
