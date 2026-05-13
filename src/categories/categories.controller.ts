import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { CategoryKind } from '@prisma/client';
import { CategoriesService } from './categories.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

@Controller('categories')
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  list(@CurrentUser('id') userId: string, @Query('kind') kind?: CategoryKind) {
    return this.categories.list(userId, kind);
  }

  @Post()
  create(
    @CurrentUser('id') userId: string,
    @Body() body: { name: string; kind?: CategoryKind; icon?: string; color?: string; parentId?: string },
  ) {
    return this.categories.create(userId, body);
  }

  @Patch(':id')
  update(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body() body: { name?: string; icon?: string; color?: string },
  ) {
    return this.categories.update(userId, id, body);
  }

  @Delete(':id')
  remove(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.categories.remove(userId, id);
  }
}
