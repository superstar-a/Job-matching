import { INestApplication, RequestMethod, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../src/app.module';

describe('Health & Foundation (Integration — Real PostgreSQL + Redis)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL =
      process.env.DATABASE_URL ??
      'postgresql://test_user:test_password@localhost:5433/job_matching_test?schema=public';
    process.env.REDIS_URL = process.env.REDIS_URL ?? 'redis://localhost:6380';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1', {
      exclude: [
        { path: 'health/live', method: RequestMethod.GET },
        { path: 'health/ready', method: RequestMethod.GET },
      ],
    });
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /health/live returns 200 ok with X-Request-Id header', async () => {
    const res = await request(app.getHttpServer()).get('/health/live').expect(200);

    expect(res.headers['x-request-id']).toMatch(/^req_/);
    expect(res.body).toMatchObject({
      status: 'ok',
      service: 'job-matching-backend',
      version: '2.0.0',
    });
  });

  it('GET /health/ready verifies live PostgreSQL and Redis connections', async () => {
    const res = await request(app.getHttpServer())
      .get('/health/ready')
      .set('X-Request-Id', 'req_integration_trace')
      .expect(200);

    expect(res.headers['x-request-id']).toBe('req_integration_trace');
    expect(res.body).toMatchObject({
      status: 'ok',
      service: 'job-matching-backend',
      checks: {
        database: 'up',
        redis: 'up',
      },
    });
  });

  it('GET /api/v1/non-existent returns unified 404 error envelope', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/non-existent').expect(404);

    expect(res.body).toMatchObject({
      success: false,
      error: {
        code: 'NOT_FOUND',
      },
    });
    expect(res.body.requestId).toMatch(/^req_/);
  });
});

