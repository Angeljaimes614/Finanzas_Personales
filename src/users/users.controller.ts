import { Body, Controller, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { UsersService } from './users.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

class PushTokenDto {
  @IsString()
  @MinLength(20)
  @MaxLength(4096)
  token!: string;

  @IsOptional()
  @IsIn(['android', 'ios', 'web'])
  platform?: 'android' | 'ios' | 'web';
}

@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  /**
   * El cliente Android sube su token de FCM tras login y al rotar. El backend
   * lo guarda en User para que PushChannel pueda enviar a ese device.
   */
  @Post('me/push-token')
  registerPushToken(
    @CurrentUser('id') userId: string,
    @Body() dto: PushTokenDto,
  ) {
    return this.users.savePushToken(userId, dto.token, dto.platform ?? 'android');
  }
}
