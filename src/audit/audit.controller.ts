import { Controller, Get, Query } from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { AuditService } from './audit.service';

@Controller('audit')
@Roles('ADMIN')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  recent(@Query('limit') limit?: string, @Query('action') action?: string) {
    const n = limit ? parseInt(limit, 10) : 100;
    return this.audit.recent(isNaN(n) ? 100 : n, action);
  }
}
