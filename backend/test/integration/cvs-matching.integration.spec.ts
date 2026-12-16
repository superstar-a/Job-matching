import { INestApplication, RequestMethod, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { CvParseStatus, Role } from '@prisma/client';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { PrismaService } from '../../src/prisma/prisma.service';

async function waitForCvCompleted(
  prisma: PrismaService,
  cvId: string,
  timeoutMs = 10000,
): Promise<CvParseStatus> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const cv = await prisma.cv.findUnique({ where: { id: cvId } });
    if (cv && (cv.parseStatus === CvParseStatus.COMPLETED || cv.parseStatus === CvParseStatus.FAILED)) {
      return cv.parseStatus;
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  return CvParseStatus.PENDING;
}

describe('CV Upload, Magic Bytes, BullMQ Async Queue & Matching (Integration — Real PG + Redis)', () => {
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
    await prisma.matchResult.deleteMany();
    await prisma.cvSkill.deleteMany();
    await prisma.cv.deleteMany();
    await prisma.application.deleteMany();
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

  it('rejects fake PDF (400), accepts real PDF (202), processes via BullMQ worker, enforces 403 ownership, and returns matches', async () => {
    // Seed 1 published job via Recruiter
    const hr = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email: 'hr.cv@test.local', fullName: 'HR CV', password: 'Password123!', role: Role.RECRUITER })
      .expect(201);
    const hrToken = hr.body.data.accessToken as string;

    const comp = await request(app.getHttpServer())
      .post('/api/v1/companies')
      .set('Authorization', `Bearer ${hrToken}`)
      .send({ name: 'MatchLab VN', location: 'TP.HCM' })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/jobs')
      .set('Authorization', `Bearer ${hrToken}`)
      .send({
        companyId: comp.body.data.id,
        title: 'NestJS PostgreSQL Developer',
        description: 'Build reliable backend APIs with TypeScript and PostgreSQL.',
        requirements: 'TypeScript, NestJS, PostgreSQL',
        location: 'TP.HCM',
        requiredSkills: ['TypeScript', 'NestJS', 'PostgreSQL'],
      })
      .expect(201);

    // Register 2 Candidates
    const candA = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email: 'canda@test.local', fullName: 'Candidate A', password: 'Password123!', role: Role.CANDIDATE })
      .expect(201);
    const tokenA = candA.body.data.accessToken as string;

    const candB = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email: 'candb@test.local', fullName: 'Candidate B', password: 'Password123!', role: Role.CANDIDATE })
      .expect(201);
    const tokenB = candB.body.data.accessToken as string;

    // 1. Spoofed file named resume.pdf with HTML content -> rejected 400 by Magic Bytes check
    await request(app.getHttpServer())
      .post('/api/v1/cvs')
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('file', Buffer.from('<html>not a pdf</html>'), 'fake.pdf')
      .expect(400);

    // 2. Valid PDF header -> 202 Accepted & queued in BullMQ Redis
    const uploadRes = await request(app.getHttpServer())
      .post('/api/v1/cvs')
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('file', Buffer.from('%PDF-1.4 TypeScript NestJS PostgreSQL Developer'), 'resume.pdf')
      .expect(202);

    const cvId = uploadRes.body.data.id as string;
    expect(uploadRes.body.data.parseStatus).toBe(CvParseStatus.PENDING);

    // 3. Wait for BullMQ worker to complete analysis & matching
    const finalStatus = await waitForCvCompleted(prisma, cvId);
    expect(finalStatus).toBe(CvParseStatus.COMPLETED);

    // 4. Candidate B gets 403 trying to view or delete Candidate A's CV
    await request(app.getHttpServer())
      .get(`/api/v1/cvs/${cvId}`)
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(403);

    await request(app.getHttpServer())
      .delete(`/api/v1/cvs/${cvId}`)
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(403);

    // 5. Candidate A retrieves ranked match results with explainable breakdown
    const matchesRes = await request(app.getHttpServer())
      .get(`/api/v1/cvs/${cvId}/matches`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);

    expect(matchesRes.body.data.length).toBeGreaterThanOrEqual(1);
    expect(matchesRes.body.data[0].matchScore).toBeGreaterThan(0);
    expect(matchesRes.body.data[0].explanation.matched_skills).toContain('NestJS');
  });
});
