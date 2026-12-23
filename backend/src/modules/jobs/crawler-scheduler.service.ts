import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue, Worker } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';
import { JobsService } from './jobs.service';

const CRAWLER_QUEUE_NAME = 'job-crawler-sync';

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
 * Schedules automatic periodic JD scraping via BullMQ Repeatable Job in Redis.
 * Runs safely even across multiple backend instances (Redis deduplicates the cron schedule).
 */
@Injectable()
export class CrawlerSchedulerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CrawlerSchedulerService.name);
  private queue: Queue | null = null;
  private worker: Worker | null = null;

  constructor(
    private readonly configService: ConfigService,
    private readonly jobsService: JobsService,
    private readonly prisma: PrismaService,
  ) {}

  async onModuleInit(): Promise<void> {
    const nodeEnv = this.configService.get<string>('NODE_ENV', 'development');
    const enabled = this.configService.get<boolean>('CRAWLER_AUTO_ENABLED', true);

    if (nodeEnv === 'test' || !enabled) {
      return;
    }

    const redisUrl = this.configService.getOrThrow<string>('REDIS_URL');
    const cronPattern = this.configService.get<string>('CRAWLER_CRON', '0 */6 * * *');
    const sourceName = this.configService.get<string>('CRAWLER_SOURCE', 'remotive');
    const connection = parseBullConnection(redisUrl);

    this.queue = new Queue(CRAWLER_QUEUE_NAME, { connection });
    this.worker = new Worker<{ sourceName: string; limit: number }>(
      CRAWLER_QUEUE_NAME,
      async (job) => {
        const result = await this.jobsService.runCrawlerSync(null, {
          sourceName: job.data.sourceName,
          limit: job.data.limit,
        });
        this.logger.log(
          `Auto-crawler synced (${result.sourceName}): scraped=${result.totalScraped}, created=${result.createdCount}, updated=${result.updatedCount}`,
        );
      },
      { connection, concurrency: 1 },
    );

    this.worker.on('failed', (job, err) => {
      this.logger.error(`Auto-crawler job ${job?.id} failed: ${err.message}`);
    });

    await this.queue.upsertJobScheduler(
      'auto-crawler-cron',
      { pattern: cronPattern },
      {
        name: 'sync-latest-jobs',
        data: { sourceName, limit: 15 },
        opts: { attempts: 2, backoff: { type: 'exponential', delay: 5000 }, removeOnComplete: 20 },
      },
    );

    this.logger.log(
      `Registered BullMQ auto-crawler cron="${cronPattern}" source="${sourceName}"`,
    );
  }

  async getScheduleStatus() {
    const lastLog = await this.prisma.auditLog.findFirst({
      where: { action: 'ADMIN_CRAWLER_SYNCED' },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true, metadata: true },
    });

    return {
      enabled: this.configService.get<boolean>('CRAWLER_AUTO_ENABLED', true),
      cron: this.configService.get<string>('CRAWLER_CRON', '0 */6 * * *'),
      defaultSource: this.configService.get<string>('CRAWLER_SOURCE', 'remotive'),
      availableSources: ['uit-forum', 'fit-hcmus', 'remotive', 'arbeitnow', 'vn-jobboard'],
      lastSyncAt: lastLog?.createdAt ?? null,
      lastSyncMetadata: lastLog?.metadata ?? null,
    };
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
