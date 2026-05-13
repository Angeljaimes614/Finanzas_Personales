import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { AccountKind } from '@prisma/client';
import { AccountsService } from './accounts.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

@Controller('accounts')
export class AccountsController {
  constructor(private readonly accounts: AccountsService) {}

  @Get() list(@CurrentUser('id') userId: string) { return this.accounts.list(userId); }

  @Post()
  create(@CurrentUser('id') userId: string, @Body() body: any) {
    return this.accounts.create(userId, body);
  }

  @Patch(':id')
  update(@CurrentUser('id') userId: string, @Param('id') id: string, @Body() body: any) {
    return this.accounts.update(userId, id, body);
  }

  @Delete(':id')
  remove(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.accounts.remove(userId, id);
  }
}
