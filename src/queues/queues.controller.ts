import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { Q, MessageJob } from './queue.constants';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';

@Controller('queues')
export class QueuesController {
  constructor(@InjectQueue(Q.MESSAGES) private readonly messagesQueue: Queue) {}

  /** Encola un mensaje para procesamiento asíncrono. Útil para webhooks. */
  @Post('messages')
  async enqueueMessage(
    @Body() body: { text: string; groupId?: string },
    @CurrentUser('id') userId: string,
  ) {
    const job = await this.messagesQueue.add(
      'process',
      { text: body.text, userId, groupId: body.groupId } satisfies MessageJob,
      { removeOnComplete: 100, removeOnFail: 200 },
    );
    return { jobId: job.id, queued: true };
  }

  /** Estado de un job. */
  @Get('messages/:jobId')
  async jobStatus(@Param('jobId') jobId: string) {
    const job = await this.messagesQueue.getJob(jobId);
    if (!job) return { found: false };
    return {
      found: true,
      id: job.id,
      name: job.name,
      state: await job.getState(),
      progress: job.progress,
      returnValue: job.returnvalue,
      failedReason: job.failedReason,
      attemptsMade: job.attemptsMade,
    };
  }

  /** Estadísticas de la cola — solo ADMIN. */
  @Get('stats')
  @Roles('ADMIN')
  async stats() {
    const counts = await this.messagesQueue.getJobCounts(
      'waiting', 'active', 'completed', 'failed', 'delayed',
    );
    return { messagesQueue: counts };
  }
}
