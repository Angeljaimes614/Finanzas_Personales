import { Controller, Get, Param, Query } from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { AdminService } from './admin.service';

@Controller('admin')
@Roles('ADMIN')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('overview')
  overview() {
    return this.admin.overview();
  }

  @Get('users')
  users(@Query('search') search?: string, @Query('limit') limit?: string) {
    return this.admin.users(search, limit ? parseInt(limit, 10) : 50);
  }

  @Get('users/:id')
  userDetail(@Param('id') id: string) {
    return this.admin.userDetail(id);
  }

  @Get('activity')
  activity() {
    return this.admin.activity();
  }

  @Get('audit')
  audit(
    @Query('action') action?: string,
    @Query('status') status?: string,
    @Query('limit') limit?: string,
  ) {
    return this.admin.audit(action, status, limit ? parseInt(limit, 10) : 100);
  }

  @Get('errors')
  errors(@Query('limit') limit?: string) {
    return this.admin.errors(limit ? parseInt(limit, 10) : 50);
  }

  @Get('health')
  health() {
    return this.admin.health();
  }
}
