import { HealthController } from './health.controller';
import { HealthService } from './health.service';

describe('HealthController', () => {
  it('delegates live and ready calls to HealthService', async () => {
    const liveRes = {
      status: 'ok' as const,
      service: 'job-matching-backend',
      version: '2.0.0',
      timestamp: '2026-01-01T00:00:00.000Z',
    };
    const readyRes = {
      status: 'ok' as const,
      service: 'job-matching-backend',
      checks: { database: 'up' as const, redis: 'up' as const },
      timestamp: '2026-01-01T00:00:00.000Z',
    };

    const serviceMock = {
      getLiveness: jest.fn(() => liveRes),
      getReadiness: jest.fn(async () => readyRes),
    };
    const controller = new HealthController(serviceMock as unknown as HealthService);

    expect(controller.live()).toEqual(liveRes);
    await expect(controller.ready()).resolves.toEqual(readyRes);
  });
});

