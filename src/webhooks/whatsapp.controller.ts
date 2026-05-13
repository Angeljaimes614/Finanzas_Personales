import {
  BadRequestException, Body, Controller, ForbiddenException, Get, Headers, HttpCode, Logger, Post, Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { createHmac } from 'crypto';
import { Public } from '../auth/decorators/public.decorator';
import { Q, MessageJob } from '../queues/queue.constants';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Webhook compatible con WhatsApp Business Cloud API (Meta).
 *
 * Verificación: Meta envía un GET con hub.mode/hub.verify_token/hub.challenge.
 *   Si nuestro WHATSAPP_VERIFY_TOKEN matchea, respondemos con el challenge.
 *
 * Recepción: POST con body Meta-formato.
 *   1. Valida HMAC (header x-hub-signature-256) si WHATSAPP_APP_SECRET está configurado.
 *   2. Extrae mensajes del payload.
 *   3. Encola cada uno en BullMQ 'messages' (procesa async).
 *   4. Responde 200 inmediato (Meta requiere <5s).
 *
 * NO incluye: envío de respuestas hacia el usuario por WhatsApp. Eso se hace en Función 15
 * (Notificaciones), donde un worker enviará el reply por la WhatsApp Cloud API.
 */
@ApiTags('webhooks')
@Controller('webhooks/whatsapp')
export class WhatsAppController {
  private readonly logger = new Logger(WhatsAppController.name);
  private readonly verifyToken: string;
  private readonly appSecret: string | undefined;

  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @InjectQueue(Q.MESSAGES) private readonly messagesQueue: Queue,
  ) {
    this.verifyToken = config.get<string>('WHATSAPP_VERIFY_TOKEN', 'finanzas-ia-verify');
    this.appSecret = config.get<string>('WHATSAPP_APP_SECRET') || undefined;
  }

  @Public()
  @Get()
  @ApiOperation({ summary: 'Verificación de webhook (Meta envía hub.challenge)' })
  verify(
    @Query('hub.mode') mode: string,
    @Query('hub.verify_token') token: string,
    @Query('hub.challenge') challenge: string,
  ) {
    if (mode === 'subscribe' && token === this.verifyToken) {
      return challenge;
    }
    throw new ForbiddenException('verify_token no coincide');
  }

  @Public()
  @Post()
  @HttpCode(200)
  @ApiOperation({ summary: 'Recibe payload Meta, valida HMAC, encola mensajes y responde 200 inmediato' })
  async receive(
    @Headers('x-hub-signature-256') signature: string | undefined,
    @Body() body: any,
  ) {
    // 1) Validación HMAC opcional
    if (this.appSecret) {
      if (!signature) throw new ForbiddenException('Firma faltante');
      const expected = 'sha256=' + createHmac('sha256', this.appSecret)
        .update(JSON.stringify(body))
        .digest('hex');
      if (signature !== expected) {
        await this.audit.log({ action: 'webhook.whatsapp', status: 'fail', metadata: { reason: 'bad_signature' } });
        throw new ForbiddenException('Firma inválida');
      }
    }

    // 2) Parsear payload formato Meta Cloud API
    const messages = this.extractMessages(body);
    if (messages.length === 0) {
      // puede ser un status update (delivered/read/etc.) — lo ignoramos por ahora
      return { ok: true, queued: 0 };
    }

    // 3) Para cada mensaje, encontrar/crear user por phone y encolar
    let queuedCount = 0;
    for (const m of messages) {
      try {
        const user = await this.findOrCreateUserByPhone(m.from);
        const job = await this.messagesQueue.add('whatsapp', {
          text: m.text,
          userId: user.id,
        } satisfies MessageJob, { removeOnComplete: 100, removeOnFail: 200 });
        queuedCount++;
        await this.audit.log({
          action: 'webhook.whatsapp',
          status: 'ok',
          userId: user.id,
          metadata: { jobId: job.id, from: m.from, type: m.type } as any,
        });
      } catch (err) {
        this.logger.error(`Fallo al procesar mensaje WhatsApp`, err as Error);
        await this.audit.log({
          action: 'webhook.whatsapp',
          status: 'fail',
          metadata: { reason: (err as Error).message } as any,
        });
      }
    }

    return { ok: true, queued: queuedCount };
  }

  // ---------- helpers ----------

  private extractMessages(body: any): Array<{ from: string; text: string; type: string }> {
    const result: Array<{ from: string; text: string; type: string }> = [];
    try {
      // Formato Meta: { entry: [ { changes: [ { value: { messages: [{ from, text:{body}, type, ... }] } } ] } ] }
      const entries = body?.entry ?? [];
      for (const e of entries) {
        const changes = e?.changes ?? [];
        for (const c of changes) {
          const msgs = c?.value?.messages ?? [];
          for (const m of msgs) {
            const text = m?.text?.body ?? m?.image?.caption ?? m?.audio?.caption ?? '';
            result.push({ from: m.from, text, type: m.type ?? 'text' });
          }
        }
      }
    } catch (err) {
      this.logger.warn(`No pude parsear payload WhatsApp: ${(err as Error).message}`);
    }
    return result;
  }

  private async findOrCreateUserByPhone(phone: string) {
    const u = await this.prisma.user.findUnique({ where: { phone } });
    if (u) return u;
    return this.prisma.user.create({
      data: {
        phone,
        name: `WhatsApp ${phone.slice(-4)}`,
        roles: ['USER'],
      },
    });
  }
}
