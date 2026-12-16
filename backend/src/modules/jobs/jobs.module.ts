import { Module } from '@nestjs/common';
import { CrawlerSchedulerService } from './crawler-scheduler.service';
import { AdminCrawlerController, JobsController } from './jobs.controller';
import { JobsService } from './jobs.service';

@Module({
  controllers: [JobsController, AdminCrawlerController],
  providers: [JobsService, CrawlerSchedulerService],
  exports: [JobsService],
})
export class JobsModule {}
