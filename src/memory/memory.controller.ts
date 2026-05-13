import { Controller, Delete, Get, Param } from '@nestjs/common';
import { MemoryService } from './memory.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

@Controller('memory')
export class MemoryController {
  constructor(private readonly memory: MemoryService) {}

  @Get()
  list(@CurrentUser('id') userId: string) {
    return this.memory.list(userId);
  }

  @Delete(':key')
  forget(@Param('key') key: string, @CurrentUser('id') userId: string) {
    return this.memory.forget(userId, key);
  }

  @Delete()
  clear(@CurrentUser('id') userId: string) {
    return this.memory.clear(userId);
  }
}
