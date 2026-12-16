import { ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { HealthService } from './health.service';

describe('HealthService', () => {
  const prismaMock = { isHealthy: jest.fn<Promise<boolean>, []>() };
  const redisMock = { isHealthy: jest.fn<Promise<boolean>, []>() };

  let service: HealthService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new HealthService(
      prismaMock as unknown as PrismaService,
      redisMock as unknown as RedisService,
    );
  });

  it('returns liveness status ok', () => {
    const res = service.getLiveness();
    expect(res.status).toBe('ok');
    expect(res.service).toBe('job-matching-backend');
    expect(res.version).toBe('2.0.0');
  });

  it('returns readiness ok when PostgreSQL and Redis are both healthy', async () => {
    prismaMock.isHealthy.mockResolvedValue(true);
    redisMock.isHealthy.mockResolvedValue(true);

    const res = await service.getReadiness();
    expect(res.status).toBe('ok');
    expect(res.checks).toEqual({ database: 'up', redis: 'up' });
  });

  it('throws ServiceUnavailableException when PostgreSQL is down', async () => {
    prismaMock.isHealthy.mockResolvedValue(false);
    redisMock.isHealthy.mockResolvedValue(true);

    await expect(service.getReadiness()).rejects.toThrow(ServiceUnavailableException);
  });

  it('throws ServiceUnavailableException when Redis is down', async () => {
    prismaMock.isHealthy.mockResolvedValue(true);
    redisMock.isHealthy.mockResolvedValue(false);

    await expect(service.getReadiness()).rejects.toThrow(ServiceUnavailableException);
  });
});

