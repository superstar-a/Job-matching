import { Module } from '@nestjs/common';
import { CvQueueService } from './cv-queue.service';
import { CvsController } from './cvs.controller';
import { CvsService } from './cvs.service';

@Module({
  controllers: [CvsController],
  providers: [CvsService, CvQueueService],
  exports: [CvsService],
})
export class CvsModule {}
