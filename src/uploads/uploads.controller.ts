import {
  BadRequestException,
  Controller, Delete, Get, Param, Post, Query, Res,
  UploadedFile, UseInterceptors, Body,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response, Express } from 'express';
import { UploadsService } from './uploads.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

const MAX_SIZE = 20 * 1024 * 1024;

@ApiTags('uploads')
@ApiBearerAuth()
@Controller('uploads')
export class UploadsController {
  constructor(private readonly uploads: UploadsService) {}

  @Post()
  @ApiOperation({ summary: 'Sube un archivo (imagen/audio). Opcional transactionId para asociar.' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_SIZE } }))
  async upload(
    @CurrentUser('id') userId: string,
    @UploadedFile() file: Express.Multer.File,
    @Body('transactionId') transactionId?: string,
  ) {
    if (!file) throw new BadRequestException('Falta archivo (campo "file" multipart)');
    return this.uploads.save(userId, {
      filename: file.originalname,
      mimeType: file.mimetype,
      buffer: file.buffer,
      transactionId,
    });
  }

  @Get()
  list(@CurrentUser('id') userId: string, @Query('limit') limit?: string) {
    return this.uploads.list(userId, limit ? parseInt(limit, 10) : 50);
  }

  @Get(':id/content')
  async content(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    const { data, mimeType, filename } = await this.uploads.readContent(userId, id);
    res.set({
      'Content-Type': mimeType,
      'Content-Disposition': `inline; filename="${filename}"`,
      'Cache-Control': 'private, max-age=3600',
    });
    res.send(data);
  }

  @Delete(':id')
  remove(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.uploads.remove(userId, id);
  }
}
