import { Controller, Delete, Get, Param, Query } from '@nestjs/common';
import { TrackedItemStatus } from '@prisma/client';
import { TrackedItemsService } from './tracked-items.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

@Controller('tracked-items')
export class TrackedItemsController {
  constructor(private readonly items: TrackedItemsService) {}

  @Get()
  list(@CurrentUser('id') userId: string, @Query('status') status?: TrackedItemStatus) {
    return this.items.list(userId, status);
  }

  @Get(':id')
  get(@Param('id') id: string, @CurrentUser('id') userId: string) {
    return this.items.get(userId, id);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser('id') userId: string) {
    return this.items.remove(userId, id);
  }
}
