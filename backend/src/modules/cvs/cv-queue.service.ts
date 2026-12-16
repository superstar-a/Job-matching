import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue, Worker } from 'bullmq';
import { CvsService } from './cvs.service';

const CV_QUEUE_NAME = 'cv-analysis';

function parseBullConnection(redisUrl: string) {
  const parsed = new URL(redisUrl);
  return {
    host: parsed.hostname || 'localhost',
    port: Number(parsed.port || 6379),
    password: parsed.password || undefined,
    maxRetriesPerRequest: null,
  };
}

/**
 * Manages asynchronous CV processing via BullMQ + Redis Queue.
 * Upload endpoint returns 202 Accepted immediately while worker handles RustFS + AI Service.
 */
@Injectable()
export class CvQueueService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CvQueueService.name);
  private queue: Queue | null = null;
  private worker: Worker | null = null;

  constructor(
    private readonly configService: ConfigService,
    private readonly cvsService: CvsService,
  ) {}

  onModuleInit(): void {
    const redisUrl = this.configService.getOrThrow<string>('REDIS_URL');
    const connection = parseBullConnection(redisUrl);

    this.queue = new Queue(CV_QUEUE_NAME, { connection });
    this.worker = new Worker<{ cvId: string }>(
      CV_QUEUE_NAME,
      async (job) => {
        await this.cvsService.processCvAnalysis(job.data.cvId);
      },
      { connection, concurrency: 2 },
    );

    this.worker.on('failed', (job, err) => {
      this.logger.error(`BullMQ job ${job?.id} failed: ${err.message}`);
    });
  }

  async enqueueAnalysis(cvId: string): Promise<void> {
    if (!this.queue) {
      await this.cvsService.processCvAnalysis(cvId);
      return;
    }
    await this.queue.add(
      'analyze-cv',
      { cvId },
      { attempts: 2, backoff: { type: 'exponential', delay: 1000 }, removeOnComplete: 50 },
    );
  }

  async onModuleDestroy(): Promise<void> {
    if (this.worker) {
      await this.worker.close();
    }
    if (this.queue) {
      await this.queue.close();
    }
  }
}
