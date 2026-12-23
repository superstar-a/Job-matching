import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Role, WorkMode } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { JobsService } from './jobs.service';

describe('JobsService', () => {
  const prismaMock = {
    job: {
      findMany: jest.fn(),
      count: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      delete: jest.fn(),
      upsert: jest.fn(),
    },
    company: {
      findUnique: jest.fn(),
      upsert: jest.fn(),
    },
    skill: {
      upsert: jest.fn(),
    },
    jobSkill: {
      upsert: jest.fn(),
      deleteMany: jest.fn(),
    },
    savedJob: {
      upsert: jest.fn(),
      deleteMany: jest.fn(),
      findMany: jest.fn(),
    },
    auditLog: {
      create: jest.fn(),
    },
  };

  const configMock = {
    getOrThrow: jest.fn((key: string) =>
      key === 'AI_SERVICE_URL' ? 'http://localhost:8000' : 'dev-key',
    ),
  };

  const recruiter = { id: 'hr-1', email: 'hr@a.b', fullName: 'HR', role: Role.RECRUITER };
  let service: JobsService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new JobsService(
      prismaMock as unknown as PrismaService,
      configMock as unknown as ConfigService,
    );
  });

  it('rejects invalid salary range and foreign company ownership on create', async () => {
    await expect(
      service.create(recruiter, {
        companyId: 'c1',
        title: 'Dev',
        description: 'Build apps well',
        requirements: 'TS',
        location: 'HCM',
        salaryMin: 40,
        salaryMax: 20,
      }),
    ).rejects.toThrow(BadRequestException);

    prismaMock.company.findUnique.mockResolvedValueOnce({ id: 'c1', ownerId: 'other-hr' });
    await expect(
      service.create(recruiter, {
        companyId: 'c1',
        title: 'Dev',
        description: 'Build apps well',
        requirements: 'TS',
        location: 'HCM',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('searches published jobs with filters and pagination', async () => {
    prismaMock.job.findMany.mockResolvedValueOnce([{ id: 'j1' }]);
    prismaMock.job.count.mockResolvedValueOnce(1);

    const res = await service.search({
      q: 'NestJS',
      workMode: WorkMode.REMOTE,
      location: 'HCM',
      skill: 'TypeScript',
      minSalary: 15000000,
      page: 1,
      limit: 10,
    });
    expect(res.data).toHaveLength(1);
    expect(res.meta).toEqual({ page: 1, limit: 10, total: 1, totalPages: 1 });
  });

  it('creates job with skills and enforces ownership on update/delete', async () => {
    prismaMock.company.findUnique.mockResolvedValueOnce({ id: 'c1', ownerId: 'hr-1' });
    prismaMock.job.create.mockResolvedValueOnce({ id: 'j1' });
    prismaMock.skill.upsert.mockResolvedValue({ id: 1 });
    prismaMock.job.findUnique.mockResolvedValueOnce({ id: 'j1', title: 'Backend' });

    const created = await service.create(recruiter, {
      companyId: 'c1',
      title: 'Backend',
      description: 'Build backend APIs',
      requirements: 'NestJS',
      location: 'HCM',
      requiredSkills: ['NestJS'],
      preferredSkills: ['Redis'],
    });
    expect(created.id).toBe('j1');

    prismaMock.job.findUnique.mockResolvedValueOnce({ id: 'j1', createdById: 'other' });
    await expect(service.update('j1', recruiter, { title: 'Hacked' })).rejects.toThrow(
      ForbiddenException,
    );

    prismaMock.job.findUnique.mockResolvedValueOnce({ id: 'j1', createdById: 'other' });
    await expect(service.remove('j1', recruiter)).rejects.toThrow(ForbiddenException);

    prismaMock.job.findUnique.mockResolvedValueOnce(null);
    await expect(service.findById('missing')).rejects.toThrow(NotFoundException);
  });

  it('upserts scraped jobs idempotently and tracks created vs updated counts', async () => {
    prismaMock.company.upsert.mockResolvedValue({ id: 'comp-1' });
    prismaMock.job.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'j-existing' });
    prismaMock.job.upsert.mockResolvedValue({ id: 'j-1' });
    prismaMock.skill.upsert.mockResolvedValue({ id: 10 });

    const res = await service.runCrawlerSync('admin-1', {
      sourceName: 'vn-jobboard',
      jobsOverride: [
        {
          external_id: 'ext-1',
          source_name: 'vn-jobboard',
          title: 'Python AI',
          company_name: 'AI Lab',
          location: 'HCM',
          description: 'Build ML',
          requirements: 'Python',
          required_skills: ['Python'],
        },
        {
          external_id: 'ext-2',
          source_name: 'vn-jobboard',
          title: 'NestJS Dev',
          company_name: 'AI Lab',
          location: 'HCM',
          description: 'Build API',
          requirements: 'NestJS',
        },
      ],
    });

    expect(res).toEqual({
      sourceName: 'vn-jobboard',
      totalScraped: 2,
      createdCount: 1,
      updatedCount: 1,
      expiredClosedCount: 0,
    });
    expect(prismaMock.auditLog.create).toHaveBeenCalledTimes(1);
  });
});
