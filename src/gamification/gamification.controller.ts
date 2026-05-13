import { Controller, Get } from '@nestjs/common';
import { GamificationService } from './gamification.service';
import { BADGE_CATALOG } from './badges.catalog';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

@Controller('gamification')
export class GamificationController {
  constructor(private readonly gamification: GamificationService) {}

  @Get('profile')
  profile(@CurrentUser('id') userId: string) {
    return this.gamification.profile(userId);
  }

  @Get('badges')
  badges() {
    return BADGE_CATALOG.map((b) => ({
      code: b.code,
      name: b.name,
      description: b.description,
      icon: b.icon,
      xpReward: b.xpReward,
    }));
  }
}
