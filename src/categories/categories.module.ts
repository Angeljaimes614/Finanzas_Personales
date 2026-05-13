import { Global, Module, OnModuleInit } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { CategoriesController } from './categories.controller';
import { CategoriesService } from './categories.service';

@Global()
@Module({
  controllers: [CategoriesController],
  providers: [CategoriesService],
  exports: [CategoriesService],
})
export class CategoriesModule implements OnModuleInit {
  private readonly logger = new Logger(CategoriesModule.name);

  constructor(private readonly categories: CategoriesService) {}

  async onModuleInit() {
    try {
      await this.categories.seedSystemCategories();
      this.logger.log('System categories ensured');
    } catch (err) {
      this.logger.warn(`Could not seed system categories: ${(err as Error).message}`);
    }
  }
}
