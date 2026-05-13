import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { REQUIRES_FEATURE } from '../decorators/requires-feature.decorator';
import { FeatureKey } from '../plans.catalog';
import { PlansService } from '../plans.service';

@Injectable()
export class PlanFeatureGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly plans: PlansService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<FeatureKey>(REQUIRES_FEATURE, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required) return true;
    const req = context.switchToHttp().getRequest();
    const user = req.user as { id?: string } | undefined;
    if (!user?.id) return false;
    await this.plans.assertFeature(user.id, required);
    return true;
  }
}
