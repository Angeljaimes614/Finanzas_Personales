import { Global, Module } from '@nestjs/common';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { GamificationListener } from './listeners/gamification.listener';
import { CacheInvalidationListener } from './listeners/cache-invalidation.listener';

@Global()
@Module({
  imports: [
    EventEmitterModule.forRoot({
      wildcard: false,
      delimiter: '.',
      maxListeners: 50,
      verboseMemoryLeak: true,
      ignoreErrors: false,
    }),
  ],
  providers: [GamificationListener, CacheInvalidationListener],
  exports: [],
})
export class EventsModule {}
