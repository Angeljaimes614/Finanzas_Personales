import { Controller, Get, Query } from '@nestjs/common';
import { TransactionKind } from '@prisma/client';
import { AnalyticsService } from './analytics.service';
import { PeriodDto, TrendDto, HeatmapDto } from './dto/period.dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('summary')
  summary(@Query() q: PeriodDto, @CurrentUser('id') userId: string) {
    return this.analytics.summary(userId, q.from, q.to, q.groupId);
  }

  @Get('by-category')
  byCategory(
    @Query() q: PeriodDto & { kind?: TransactionKind },
    @CurrentUser('id') userId: string,
  ) {
    const kind = (q.kind ?? TransactionKind.EXPENSE) as TransactionKind;
    return this.analytics.byCategory(userId, kind, q.from, q.to, q.groupId);
  }

  @Get('trend')
  trend(@Query() q: TrendDto, @CurrentUser('id') userId: string) {
    return this.analytics.trend(userId, q.months ?? 6);
  }

  @Get('heatmap')
  heatmap(@Query() q: HeatmapDto, @CurrentUser('id') userId: string) {
    return this.analytics.heatmap(userId, q.days ?? 90);
  }

  @Get('comparison')
  comparison(@CurrentUser('id') userId: string) {
    return this.analytics.comparison(userId);
  }

  @Get('insights')
  insights(@CurrentUser('id') userId: string) {
    return this.analytics.insights(userId);
  }
}
