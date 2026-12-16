import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../redis/redis.service';

export interface LivenessResult {
  status: 'ok';
  service: string;
  version: string;
  timestamp: string;
}

export interface ReadinessResult {
  status: 'ok' | 'degraded';
  service: string;
  checks: {
    database: 'up' | 'down';
    redis: 'up' | 'down';
  };
  timestamp: string;
}

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  getLiveness(): LivenessResult {
    return {
      status: 'ok',
      service: 'job-matching-backend',
      version: '2.0.0',
      timestamp: new Date().toISOString(),
    };
  }

  async getReadiness(): Promise<ReadinessResult> {
    const [dbOk, redisOk] = await Promise.all([
      this.prisma.isHealthy(),
      this.redis.isHealthy(),
    ]);

    const result: ReadinessResult = {
      status: dbOk && redisOk ? 'ok' : 'degraded',
      service: 'job-matching-backend',
      checks: {
        database: dbOk ? 'up' : 'down',
        redis: redisOk ? 'up' : 'down',
      },
      timestamp: new Date().toISOString(),
    };

    if (!dbOk || !redisOk) {
      throw new ServiceUnavailableException({
        code: 'SERVICE_NOT_READY',
        message: 'Một hoặc nhiều dịch vụ phụ thuộc chưa sẵn sàng.',
        details: [result.checks],
      });
    }

    return result;
  }
}

