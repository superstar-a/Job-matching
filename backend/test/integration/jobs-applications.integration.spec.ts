import { INestApplication, RequestMethod, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ApplicationStatus, Role, WorkMode } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { PrismaService } from '../../src/prisma/prisma.service';

describe('Companies, Jobs, Applications & Crawler Upsert (Integration — Real PostgreSQL)', () => {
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
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await app.init();

    prisma = app.get(PrismaService);
    await prisma.application.deleteMany();
    await prisma.savedJob.deleteMany();
    await prisma.jobSkill.deleteMany();
    await prisma.job.deleteMany();
    await prisma.company.deleteMany();
    await prisma.auditLog.deleteMany();
    await prisma.refreshToken.deleteMany();
    await prisma.candidateProfile.deleteMany();
    await prisma.user.deleteMany();
  });

  afterAll(async () => {
    await app.close();
  });

  it('supports full Recruiter -> Candidate -> Application workflow and enforces ownership', async () => {
    // Register Recruiter 1, Recruiter 2, Candidate
    const hr1Res = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email: 'hr1@co.local', fullName: 'HR One', password: 'Password123!', role: Role.RECRUITER })
      .expect(201);
    const hr1Token = hr1Res.body.data.accessToken as string;

    const hr2Res = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email: 'hr2@co.local', fullName: 'HR Two', password: 'Password123!', role: Role.RECRUITER })
      .expect(201);
    const hr2Token = hr2Res.body.data.accessToken as string;

    const candRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email: 'cand@u.local', fullName: 'Ứng Viên', password: 'Password123!', role: Role.CANDIDATE })
      .expect(201);
    const candToken = candRes.body.data.accessToken as string;

    // HR 1 creates Company & Job
    const compRes = await request(app.getHttpServer())
      .post('/api/v1/companies')
      .set('Authorization', `Bearer ${hr1Token}`)
      .send({ name: 'VietSoft Corp', location: 'TP.HCM' })
      .expect(201);
    const companyId = compRes.body.data.id as string;

    const jobRes = await request(app.getHttpServer())
      .post('/api/v1/jobs')
      .set('Authorization', `Bearer ${hr1Token}`)
      .send({
        companyId,
        title: 'Backend NestJS Engineer',
        description: 'Build high-throughput NestJS APIs backed by PostgreSQL.',
        requirements: 'TypeScript, NestJS, PostgreSQL',
        location: 'TP.HCM',
        workMode: WorkMode.HYBRID,
        salaryMin: 20000000,
        salaryMax: 35000000,
        requiredSkills: ['TypeScript', 'NestJS', 'PostgreSQL'],
        preferredSkills: ['Redis'],
      })
      .expect(201);
    const jobId = jobRes.body.data.id as string;

    // HR 2 is forbidden from modifying HR 1's job
    await request(app.getHttpServer())
      .patch(`/api/v1/jobs/${jobId}`)
      .set('Authorization', `Bearer ${hr2Token}`)
      .send({ title: 'Unauthorized Edit' })
      .expect(403);

    // Public search finds job by skill & keyword
    const searchRes = await request(app.getHttpServer())
      .get('/api/v1/jobs?q=NestJS&skill=PostgreSQL&workMode=HYBRID')
      .expect(200);
    expect(searchRes.body.data).toHaveLength(1);
    expect(searchRes.body.data[0].id).toBe(jobId);

    // Candidate saves job and applies (second apply returns 409)
    await request(app.getHttpServer())
      .post(`/api/v1/jobs/${jobId}/save`)
      .set('Authorization', `Bearer ${candToken}`)
      .expect(201);

    const applyRes = await request(app.getHttpServer())
      .post('/api/v1/applications')
      .set('Authorization', `Bearer ${candToken}`)
      .send({ jobId, coverLetter: 'Tôi rất hứng thú với vị trí NestJS này.' })
      .expect(201);
    const appId = applyRes.body.data.id as string;

    await request(app.getHttpServer())
      .post('/api/v1/applications')
      .set('Authorization', `Bearer ${candToken}`)
      .send({ jobId })
      .expect(409);

    // HR 1 reviews applicants & moves status to INTERVIEW
    const applicantsRes = await request(app.getHttpServer())
      .get(`/api/v1/applications/job/${jobId}`)
      .set('Authorization', `Bearer ${hr1Token}`)
      .expect(200);
    expect(applicantsRes.body.data).toHaveLength(1);

    const statusRes = await request(app.getHttpServer())
      .patch(`/api/v1/applications/${appId}/status`)
      .set('Authorization', `Bearer ${hr1Token}`)
      .send({ status: ApplicationStatus.INTERVIEW, recruiterNote: 'Mời phỏng vấn vòng 1' })
      .expect(200);
    expect(statusRes.body.data.status).toBe(ApplicationStatus.INTERVIEW);
  });

  it('Admin crawler sync upserts scraped jobs idempotently without duplicates', async () => {
    const hash = await bcrypt.hash('AdminPass123!', 10);
    await prisma.user.create({
      data: {
        email: 'admin.crawl@test.local',
        fullName: 'Admin',
        passwordHash: hash,
        role: Role.ADMIN,
      },
    });

    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'admin.crawl@test.local', password: 'AdminPass123!' })
      .expect(200);
    const adminToken = login.body.data.accessToken as string;

    const payload = {
      sourceName: 'vn-jobboard',
      jobsOverride: [
        {
          external_id: 'crawl-100',
          source_name: 'vn-jobboard',
          title: 'FastAPI AI Engineer',
          company_name: 'AI Vietnam',
          location: 'Hà Nội',
          work_mode: WorkMode.REMOTE,
          salary_min: 25000000,
          salary_max: 40000000,
          description: 'Build NLP inference microservices.',
          requirements: 'Python, FastAPI, Docker',
          required_skills: ['Python', 'FastAPI'],
          preferred_skills: ['Docker'],
        },
      ],
    };

    const run1 = await request(app.getHttpServer())
      .post('/api/v1/admin/crawler/run')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(payload)
      .expect(201);
    expect(run1.body.data).toMatchObject({ createdCount: 1, updatedCount: 0 });

    // Second run with same external_id -> updatedCount=1, createdCount=0 (zero duplicates!)
    const run2 = await request(app.getHttpServer())
      .post('/api/v1/admin/crawler/run')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(payload)
      .expect(201);
    expect(run2.body.data).toMatchObject({ createdCount: 0, updatedCount: 1 });

    // Admin can inspect BullMQ auto-crawler schedule & last sync timestamp
    const sched = await request(app.getHttpServer())
      .get('/api/v1/admin/crawler/schedule')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(sched.body.data.availableSources).toContain('remotive');
    expect(sched.body.data.lastSyncAt).toBeTruthy();
  });
});
