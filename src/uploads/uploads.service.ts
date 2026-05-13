import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MessageSource } from '@prisma/client';
import { createHash } from 'crypto';
import { promises as fs } from 'fs';
import { join, extname } from 'path';
import { PrismaService } from '../prisma/prisma.service';

export interface UploadInput {
  filename: string;
  mimeType: string;
  buffer: Buffer;
  transactionId?: string;
}

@Injectable()
export class UploadsService {
  private readonly storageRoot: string;

  constructor(private readonly prisma: PrismaService, config: ConfigService) {
    this.storageRoot = config.get<string>('UPLOADS_DIR', join(process.cwd(), 'storage'));
  }

  private detectSource(mimeType: string): MessageSource {
    if (mimeType.startsWith('image/')) return MessageSource.IMAGE;
    if (mimeType.startsWith('audio/')) return MessageSource.AUDIO;
    return MessageSource.TEXT;
  }

  async save(userId: string, input: UploadInput) {
    const hash = createHash('sha256').update(input.buffer).digest('hex');
    const ext = extname(input.filename) || (input.mimeType.startsWith('image/png') ? '.png' : '');
    const now = new Date();
    const subdir = join(String(now.getFullYear()), String(now.getMonth() + 1).padStart(2, '0'));
    const relPath = join(subdir, `${hash}${ext}`);
    const absPath = join(this.storageRoot, relPath);

    // Asegurar directorio
    await fs.mkdir(join(this.storageRoot, subdir), { recursive: true });

    // Dedup: si ya existe el hash para el user, reusar
    const existing = await this.prisma.upload.findFirst({ where: { userId, hash } });
    if (existing) {
      // Si vino transactionId distinto, actualizar el link
      if (input.transactionId && existing.transactionId !== input.transactionId) {
        await this.prisma.upload.update({
          where: { id: existing.id },
          data: { transactionId: input.transactionId },
        });
      }
      return this.publicUpload(existing);
    }

    // Escribir archivo
    try {
      await fs.access(absPath);
    } catch {
      await fs.writeFile(absPath, input.buffer);
    }

    const row = await this.prisma.upload.create({
      data: {
        userId,
        transactionId: input.transactionId ?? null,
        filename: input.filename,
        mimeType: input.mimeType,
        sizeBytes: input.buffer.length,
        storagePath: relPath.replace(/\\/g, '/'),
        hash,
        source: this.detectSource(input.mimeType),
      },
    });
    return this.publicUpload(row);
  }

  async list(userId: string, limit = 50) {
    const rows = await this.prisma.upload.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: Math.min(limit, 200),
    });
    return rows.map((r) => this.publicUpload(r));
  }

  async readContent(userId: string, id: string) {
    const row = await this.prisma.upload.findUnique({ where: { id } });
    if (!row) throw new NotFoundException();
    if (row.userId !== userId) throw new ForbiddenException();
    const absPath = join(this.storageRoot, row.storagePath);
    const data = await fs.readFile(absPath);
    return { data, mimeType: row.mimeType, filename: row.filename };
  }

  async remove(userId: string, id: string) {
    const row = await this.prisma.upload.findUnique({ where: { id } });
    if (!row) throw new NotFoundException();
    if (row.userId !== userId) throw new ForbiddenException();
    // No borramos el archivo físico (dedup posible). Solo el registro.
    await this.prisma.upload.delete({ where: { id } });
    return { ok: true };
  }

  private publicUpload(row: any) {
    return {
      id: row.id,
      filename: row.filename,
      mimeType: row.mimeType,
      sizeBytes: row.sizeBytes,
      hash: row.hash,
      source: row.source,
      transactionId: row.transactionId,
      createdAt: row.createdAt.toISOString(),
      contentUrl: `/uploads/${row.id}/content`,
    };
  }
}
