import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ReminderStatus } from '@prisma/client';
import { RemindersService } from './reminders.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

@Controller('reminders')
export class RemindersController {
  constructor(private readonly reminders: RemindersService) {}

  @Get() list(@CurrentUser('id') userId: string, @Query('status') status?: ReminderStatus) {
    return this.reminders.list(userId, status);
  }

  @Get('upcoming')
  upcoming(@CurrentUser('id') userId: string, @Query('days') days?: string) {
    return this.reminders.upcoming(userId, days ? Math.min(60, parseInt(days, 10)) : 14);
  }

  @Post() create(@CurrentUser('id') userId: string, @Body() body: any) {
    return this.reminders.create(userId, body);
  }

  @Patch(':id') update(@CurrentUser('id') userId: string, @Param('id') id: string, @Body() body: any) {
    return this.reminders.update(userId, id, body);
  }

  @Delete(':id') remove(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.reminders.remove(userId, id);
  }
}
