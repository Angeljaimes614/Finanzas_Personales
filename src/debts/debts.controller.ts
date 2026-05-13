import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { DebtDirection, DebtStatus } from '@prisma/client';
import { DebtsService } from './debts.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

interface CreateDebtBody {
  counterparty: string;
  direction: DebtDirection;
  amount: number;
  currency?: string;
  description?: string;
  occurredAt?: string;
  groupId?: string;
}

@ApiTags('debts')
@ApiBearerAuth()
@Controller('debts')
export class DebtsController {
  constructor(private readonly debts: DebtsService) {}

  @Get()
  list(@CurrentUser('id') userId: string, @Query('status') status?: DebtStatus) {
    return this.debts.list(userId, status);
  }

  @Get('summary')
  summary(@CurrentUser('id') userId: string) {
    return this.debts.summary(userId);
  }

  @Get(':id')
  get(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.debts.get(userId, id);
  }

  @Post()
  create(@CurrentUser('id') userId: string, @Body() body: CreateDebtBody) {
    return this.debts.create(userId, body);
  }

  @Patch(':id')
  update(@CurrentUser('id') userId: string, @Param('id') id: string, @Body() body: Partial<CreateDebtBody & { status: DebtStatus }>) {
    return this.debts.update(userId, id, body);
  }

  @Post(':id/settle')
  settle(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.debts.settle(userId, id);
  }

  @Delete(':id')
  remove(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.debts.remove(userId, id);
  }
}
