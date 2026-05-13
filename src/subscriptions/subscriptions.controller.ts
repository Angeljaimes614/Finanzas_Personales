import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { SubscriptionStatus } from '@prisma/client';
import { SubscriptionsService } from './subscriptions.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

@Controller('subscriptions')
export class SubscriptionsController {
  constructor(private readonly subs: SubscriptionsService) {}

  @Get() list(@CurrentUser('id') userId: string, @Query('status') status?: SubscriptionStatus) {
    return this.subs.list(userId, status);
  }

  @Post() create(@CurrentUser('id') userId: string, @Body() body: any) {
    return this.subs.create(userId, body);
  }

  @Patch(':id') update(@CurrentUser('id') userId: string, @Param('id') id: string, @Body() body: any) {
    return this.subs.update(userId, id, body);
  }

  @Delete(':id') remove(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.subs.remove(userId, id);
  }
}
