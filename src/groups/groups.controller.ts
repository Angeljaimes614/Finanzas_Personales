import {
  Body, Controller, Delete, Get, Param, Patch, Post, Query,
} from '@nestjs/common';
import { GroupKind, GroupRole } from '@prisma/client';
import { GroupsService } from './groups.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

interface CreateGroupBody {
  name: string;
  kind?: GroupKind;
  currency?: string;
}

interface AddMemberBody {
  name?: string;
  userId?: string;
  role?: GroupRole;
}

interface ChangeRoleBody {
  role: GroupRole;
}

@Controller('groups')
export class GroupsController {
  constructor(private readonly groups: GroupsService) {}

  @Get()
  list(@CurrentUser('id') userId: string) {
    return this.groups.list(userId);
  }

  @Post()
  create(@Body() body: CreateGroupBody, @CurrentUser('id') userId: string) {
    return this.groups.create(userId, {
      name: body.name,
      kind: body.kind,
      currency: body.currency,
    });
  }

  @Get(':id')
  detail(@Param('id') id: string, @CurrentUser('id') userId: string) {
    return this.groups.detail(userId, id);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser('id') userId: string) {
    return this.groups.remove(userId, id);
  }

  @Post(':id/members')
  addMember(
    @Param('id') groupId: string,
    @Body() body: AddMemberBody,
    @CurrentUser('id') userId: string,
  ) {
    return this.groups.addMember(userId, groupId, body);
  }

  @Patch(':id/members/:memberId')
  changeRole(
    @Param('id') groupId: string,
    @Param('memberId') memberId: string,
    @Body() body: ChangeRoleBody,
    @CurrentUser('id') userId: string,
  ) {
    return this.groups.changeRole(userId, groupId, memberId, body.role);
  }

  @Delete(':id/members/:memberId')
  removeMember(
    @Param('id') groupId: string,
    @Param('memberId') memberId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.groups.removeMember(userId, groupId, memberId);
  }

  @Post(':id/leave')
  leave(@Param('id') groupId: string, @CurrentUser('id') userId: string) {
    return this.groups.leave(userId, groupId);
  }

  @Get(':id/summary')
  summary(@Param('id') groupId: string, @CurrentUser('id') userId: string) {
    return this.groups.summary(userId, groupId);
  }

  @Get(':id/transactions')
  transactions(
    @Param('id') groupId: string,
    @CurrentUser('id') userId: string,
    @Query('limit') limit?: string,
  ) {
    return this.groups.transactions(
      userId,
      groupId,
      limit ? parseInt(limit, 10) : 50,
    );
  }
}
