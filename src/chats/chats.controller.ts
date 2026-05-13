import { Controller, Get, Param, Query } from '@nestjs/common';
import { ChatsService } from './chats.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

@Controller('chats')
export class ChatsController {
  constructor(private readonly chats: ChatsService) {}

  @Get() list(@CurrentUser('id') userId: string, @Query('limit') limit?: string) {
    return this.chats.list(userId, limit ? parseInt(limit, 10) : 20);
  }

  @Get(':id')
  detail(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.chats.detail(userId, id);
  }
}
