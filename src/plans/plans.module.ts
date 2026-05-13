import { Global, Logger, Module, OnModuleInit } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { PlansController } from './plans.controller';
import { PlansService } from './plans.service';
import { PlanFeatureGuard } from './guards/plan-feature.guard';

@Global()
@Module({
  controllers: [PlansController],
  providers: [
    PlansService,
    { provide: APP_GUARD, useClass: PlanFeatureGuard },
  ],
  exports: [PlansService],
})
export class PlansModule implements OnModuleInit {
  private readonly logger = new Logger(PlansModule.name);

  constructor(private readonly plans: PlansService) {}

  async onModuleInit() {
    try {
      await this.plans.seedCatalog();
    } catch (err) {
      this.logger.warn(`Could not seed plan catalog: ${(err as Error).message}`);
    }
  }
}
