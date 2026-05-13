import { Controller, Get } from '@nestjs/common';
import { AdvisorService } from './advisor.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

@Controller('advisor')
export class AdvisorController {
  constructor(private readonly advisor: AdvisorService) {}

  @Get('weekly')
  weekly(@CurrentUser('id') userId: string) {
    return this.advisor.weekly(userId);
  }

  @Get('monthly')
  monthly(@CurrentUser('id') userId: string) {
    return this.advisor.monthly(userId);
  }

  @Get('patterns')
  patterns(@CurrentUser('id') userId: string) {
    return this.advisor.patterns(userId);
  }

  @Get('forecast')
  forecast(@CurrentUser('id') userId: string) {
    return this.advisor.forecast(userId);
  }
}
