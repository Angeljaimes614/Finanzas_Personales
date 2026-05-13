import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(private readonly prisma: PrismaService) {}

  async savePushToken(userId: string, token: string, platform: string) {
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        pushToken: token,
        pushPlatform: platform,
        pushTokenAt: new Date(),
      },
    });
    this.logger.log(`push token registrado para user ${userId} (${platform})`);
    return { ok: true };
  }

  async clearPushToken(userId: string) {
    await this.prisma.user.update({
      where: { id: userId },
      data: { pushToken: null, pushTokenAt: null },
    });
    return { ok: true };
  }
}
