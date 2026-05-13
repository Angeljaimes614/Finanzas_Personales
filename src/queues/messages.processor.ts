import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { Q, MessageJob } from './queue.constants';
import { MessagesService } from '../messages/messages.service';

/**
 * Worker que consume la cola 'messages'.
 * Útil para procesar mensajes asíncronos (ej. webhooks WhatsApp).
 * Cuando el sistema reciba un mensaje vía webhook, encola un job aquí
 * para no bloquear el response al proveedor.
 */
@Processor(Q.MESSAGES, { concurrency: 5 })
export class MessagesProcessor extends WorkerHost {
  private readonly logger = new Logger(MessagesProcessor.name);

  constructor(private readonly messages: MessagesService) {
    super();
  }

  async process(job: Job<MessageJob>) {
    this.logger.log(`Procesando job ${job.id}: user=${job.data.userId} text="${(job.data.text ?? '').slice(0, 60)}"`);
    const result = await this.messages.handle({
      text: job.data.text,
      userId: job.data.userId,
      groupId: job.data.groupId,
    });
    this.logger.log(`Job ${job.id} listo: type=${result.event.type} persisted=${result.record.kind}`);
    return {
      reply: result.reply,
      eventType: result.event.type,
      persistedKind: result.record.kind,
    };
  }
}
