import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { HealthService, LivenessResult, ReadinessResult } from './health.service';

@ApiTags('Health')
@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get('live')
  @ApiOperation({ summary: 'Liveness probe — kiểm tra tiến trình Backend còn sống' })
  live(): LivenessResult {
    return this.healthService.getLiveness();
  }

  @Get('ready')
  @ApiOperation({ summary: 'Readiness probe — kiểm tra kết nối PostgreSQL và Redis' })
  ready(): Promise<ReadinessResult> {
    return this.healthService.getReadiness();
  }
}

