import {
  BadRequestException,
  Body,
  Controller,
  Post,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { AnyFilesInterceptor } from '@nestjs/platform-express';
import type { Express } from 'express';
import { SendMessageDto } from './dto/send-message.dto';
import { MessagesService } from './messages.service';
import { MediaInput } from '../gemini/gemini.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

const MAX_FILES = 4;
const MAX_FILE_SIZE = 20 * 1024 * 1024; // 20 MB
const ALLOWED_PREFIXES = ['image/', 'audio/'];

/**
 * Fallback para clientes que mandan octet-stream (curl, WhatsApp, etc.).
 * Mapea la extensión del archivo al mimetype real que Gemini Flash soporta.
 */
const EXTENSION_TO_MIME: Record<string, string> = {
  '.png':  'image/png',
  '.jpg':  'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.heic': 'image/heic',
  '.heif': 'image/heif',
  '.gif':  'image/gif',
  '.wav':  'audio/wav',
  '.mp3':  'audio/mpeg',
  '.m4a':  'audio/mp4',
  '.ogg':  'audio/ogg',
  '.oga':  'audio/ogg',
  '.opus': 'audio/ogg',
  '.flac': 'audio/flac',
  '.aac':  'audio/aac',
  '.aiff': 'audio/aiff',
  '.webm': 'audio/webm', // Gemini puede rechazar; preferir ogg desde el navegador
};

function resolveMime(mimeFromClient: string, filename: string | undefined): string {
  const trustable = mimeFromClient && mimeFromClient !== 'application/octet-stream';
  if (trustable) return mimeFromClient;
  if (!filename) return mimeFromClient;
  const dot = filename.lastIndexOf('.');
  if (dot < 0) return mimeFromClient;
  const ext = filename.slice(dot).toLowerCase();
  return EXTENSION_TO_MIME[ext] ?? mimeFromClient;
}

@Controller('messages')
export class MessagesController {
  constructor(private readonly messages: MessagesService) {}

  /**
   * Acepta JSON `{ text }` o `multipart/form-data` con campos `text`, `userId`,
   * y archivos (image/* o audio/*). El controller acepta ambos formatos.
   */
  @Post()
  @UseInterceptors(
    AnyFilesInterceptor({
      limits: { files: MAX_FILES, fileSize: MAX_FILE_SIZE },
    }),
  )
  async send(
    @Body() body: SendMessageDto,
    @UploadedFiles() files: Express.Multer.File[] = [],
    @CurrentUser('id') userId?: string,
  ) {
    const media: MediaInput[] = files.map((f) => {
      const mimeType = resolveMime(f.mimetype, f.originalname);
      if (!ALLOWED_PREFIXES.some((p) => mimeType.startsWith(p))) {
        throw new BadRequestException(
          `Tipo de archivo no soportado: ${mimeType} (${f.originalname}). Solo image/* y audio/*.`,
        );
      }
      return {
        mimeType,
        data: f.buffer,
        filename: f.originalname,
      };
    });

    if (!body.text && media.length === 0) {
      throw new BadRequestException(
        'Necesitas mandar texto, una imagen o un audio.',
      );
    }

    return this.messages.handle({
      text: body.text,
      userId: userId ?? body.userId,
      groupId: body.groupId,
      media,
    });
  }
}
