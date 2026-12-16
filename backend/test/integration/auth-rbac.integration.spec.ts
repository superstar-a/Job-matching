import { INestApplication, RequestMethod, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AccountStatus, Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { PrismaService } from '../../src/prisma/prisma.service';

describe('Auth & RBAC (Integration — Real PostgreSQL + Redis)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL =
      process.env.DATABASE_URL ??
      'postgresql://test_user:test_password@localhost:5433/job_matching_test?schema=public';
    process.env.REDIS_URL = process.env.REDIS_URL ?? 'redis://localhost:6380';
    process.env.JWT_ACCESS_SECRET =
      process.env.JWT_ACCESS_SECRET ?? 'integration_test_access_secret_32chars';
    process.env.JWT_REFRESH_SECRET =
      process.env.JWT_REFRESH_SECRET ?? 'integration_test_refresh_secret_32chars';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.use(cookieParser());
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

    prisma = app.get(PrismaService);
    await prisma.auditLog.deleteMany();
    await prisma.refreshToken.deleteMany();
    await prisma.candidateProfile.deleteMany();
    await prisma.user.deleteMany();
  });

  afterAll(async () => {
    await app.close();
  });

  it('registers candidate, enforces duplicate 409, logs in, rotates refresh token, detects reuse, and logs out', async () => {
    // 1. Register
    const regRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: 'student.int@test.local',
        fullName: 'Sinh Viên Test',
        password: 'Password123!',
      })
      .expect(201);

    expect(regRes.body.success).toBe(true);
    expect(regRes.body.data.user.role).toBe(Role.CANDIDATE);
    expect(regRes.body.data.accessToken).toBeDefined();
    const cookies1 = regRes.headers['set-cookie'] as unknown as string[];
    expect(cookies1.some((c) => c.startsWith('refresh_token='))).toBe(true);

    // 2. Duplicate email -> 409
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: 'student.int@test.local',
        fullName: 'Dup',
        password: 'Password123!',
      })
      .expect(409);

    // 3. GET /auth/me with Bearer token
    const meRes = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${regRes.body.data.accessToken}`)
      .expect(200);
    expect(meRes.body.data.email).toBe('student.int@test.local');

    // 4. Candidate updates own profile
    const profileRes = await request(app.getHttpServer())
      .patch('/api/v1/users/me/profile')
      .set('Authorization', `Bearer ${regRes.body.data.accessToken}`)
      .send({
        headline: 'Junior NestJS Developer',
        yearsExperience: 1,
        location: 'TP.HCM',
      })
      .expect(200);
    expect(profileRes.body.data.candidateProfile.headline).toBe('Junior NestJS Developer');

    // 5. Candidate blocked (403) from Admin endpoint
    await request(app.getHttpServer())
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${regRes.body.data.accessToken}`)
      .expect(403);

    // 6. Refresh token rotation
    const refreshRes = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', cookies1)
      .expect(200);
    const cookies2 = refreshRes.headers['set-cookie'] as unknown as string[];
    expect(refreshRes.body.data.accessToken).toBeDefined();

    // 7. Reusing old rotated refresh token -> 401 + revokes all user sessions
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', cookies1)
      .expect(401);

    // The newer token (cookies2) was also revoked by reuse detection -> 401
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', cookies2)
      .expect(401);
  });

  it('allows ADMIN to list users and suspend an account (blocking further access)', async () => {
    const adminHash = await bcrypt.hash('AdminPass123!', 10);
    await prisma.user.create({
      data: {
        email: 'admin.int@test.local',
        fullName: 'Root Admin',
        passwordHash: adminHash,
        role: Role.ADMIN,
      },
    });

    const loginAdmin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'admin.int@test.local', password: 'AdminPass123!' })
      .expect(200);

    const adminToken = loginAdmin.body.data.accessToken as string;

    const listRes = await request(app.getHttpServer())
      .get('/api/v1/users?page=1&limit=10')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(listRes.body.data.length).toBeGreaterThanOrEqual(2);
    expect(listRes.body.meta.total).toBeGreaterThanOrEqual(2);

    const candidate = listRes.body.data.find(
      (u: { email: string }) => u.email === 'student.int@test.local',
    );

    await request(app.getHttpServer())
      .patch(`/api/v1/users/${candidate.id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: AccountStatus.SUSPENDED })
      .expect(200);

    // Suspended user can no longer login
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'student.int@test.local', password: 'Password123!' })
      .expect(401);
  });
});
