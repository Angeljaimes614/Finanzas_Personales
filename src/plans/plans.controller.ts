import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PlansService } from './plans.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Public } from '../auth/decorators/public.decorator';

interface UpgradeBody {
  slug: string;
}

@ApiTags('plans')
@ApiBearerAuth()
@Controller('plans')
export class PlansController {
  constructor(private readonly plans: PlansService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Lista pública de planes (Free/Premium/Family/Business)' })
  list() {
    return this.plans.listPublic();
  }

  @Public()
  @Get(':slug')
  detail(@Param('slug') slug: string) {
    return this.plans.getBySlug(slug);
  }

  @Get('me/current')
  @ApiOperation({ summary: 'Plan actual del user logueado + features completas' })
  myPlan(@CurrentUser('id') userId: string) {
    return this.plans.getMyPlan(userId);
  }

  @Post('me/upgrade')
  @ApiOperation({ summary: 'Cambia el plan del user (stub sin payment — para producción integrar Stripe)' })
  upgrade(@CurrentUser('id') userId: string, @Body() body: UpgradeBody) {
    return this.plans.upgrade(userId, body.slug);
  }
}
