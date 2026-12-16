import { Module } from '@nestjs/common';
import { AdminCrawlerController, JobsController } from './jobs.controller';
import { JobsService } from './jobs.service';

@Module({
  controllers: [JobsController, AdminCrawlerController],
  providers: [JobsService],
  exports: [JobsService],
})
export class JobsModule {}
