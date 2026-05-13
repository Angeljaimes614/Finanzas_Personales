import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { GoalStatus } from '@prisma/client';
import { GoalsService } from './goals.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

@Controller('goals')
export class GoalsController {
  constructor(private readonly goals: GoalsService) {}

  @Get() list(@CurrentUser('id') userId: string, @Query('status') status?: GoalStatus) {
    return this.goals.list(userId, status);
  }

  @Post() create(@CurrentUser('id') userId: string, @Body() body: any) {
    return this.goals.create(userId, body);
  }

  @Post(':id/contribute')
  contribute(@CurrentUser('id') userId: string, @Param('id') id: string, @Body() body: { amount: number }) {
    return this.goals.contribute(userId, id, body.amount);
  }

  @Patch(':id') update(@CurrentUser('id') userId: string, @Param('id') id: string, @Body() body: any) {
    return this.goals.update(userId, id, body);
  }

  @Delete(':id') remove(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.goals.remove(userId, id);
  }
}
