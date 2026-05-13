import { Global, Module } from '@nestjs/common';
import { TrackedItemsController } from './tracked-items.controller';
import { TrackedItemsService } from './tracked-items.service';

@Global()
@Module({
  controllers: [TrackedItemsController],
  providers: [TrackedItemsService],
  exports: [TrackedItemsService],
})
export class TrackedItemsModule {}
