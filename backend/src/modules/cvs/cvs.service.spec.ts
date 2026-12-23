import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CvParseStatus, Role } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../../storage/storage.service';
import { CvsService } from './cvs.service';

describe('CvsService', () => {
  const prismaMock = {
    cv: {
      count: jest.fn(),
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    cvSkill: {
      deleteMany: jest.fn(),
      upsert: jest.fn(),
    },
    skill: {
      upsert: jest.fn(),
    },
    job: {
      findMany: jest.fn(),
    },
    matchResult: {
      upsert: jest.fn(),
      findMany: jest.fn(),
    },
    auditLog: {
      create: jest.fn(),
    },
  };

  const storageMock = {
    uploadObject: jest.fn(async () => undefined),
    downloadObject: jest.fn(async () => Buffer.from('%PDF-1.4 TypeScript NestJS')),
    deleteObject: jest.fn(async () => undefined),
  };

  const configMock = {
    get: jest.fn((key: string, def: string) => (key === 'NODE_ENV' ? 'test' : def)),
  };

  const candidate = { id: 'cand-1', email: 'c@a.b', fullName: 'C', role: Role.CANDIDATE };
  let service: CvsService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new CvsService(
      prismaMock as unknown as PrismaService,
      storageMock as unknown as StorageService,
      configMock as unknown as ConfigService,
    );
  });

  it('uploads validated PDF to RustFS, creates PENDING CV, writes audit log, and enqueues job', async () => {
    prismaMock.cv.count.mockResolvedValueOnce(0);
    prismaMock.cv.create.mockResolvedValueOnce({
      id: 'cv-1',
      parseStatus: CvParseStatus.PENDING,
      fileSizeBytes: 20,
    });
    const enqueue = jest.fn(async () => undefined);

    const res = await service.createFromUpload(
      'cand-1',
      { originalname: 'resume.pdf', buffer: Buffer.from('%PDF-1.4 Resume Text') },
      enqueue,
    );

    expect(res.id).toBe('cv-1');
    expect(storageMock.uploadObject).toHaveBeenCalledTimes(1);
    expect(enqueue).toHaveBeenCalledWith('cv-1');
    expect(prismaMock.auditLog.create).toHaveBeenCalledTimes(1);
  });

  it('decodes Multer latin1-mojibake Vietnamese filenames back to valid UTF-8', async () => {
    prismaMock.cv.count.mockResolvedValueOnce(0);
    prismaMock.cv.create.mockImplementationOnce(async ({ data }: { data: Record<string, unknown> }) => ({
      id: 'cv-vn',
      ...data,
    }));
    const mojibakeName = Buffer.from('PHẠM CÔNG SỸ.pdf', 'utf8').toString('latin1');

    const res = await service.createFromUpload(
      'cand-1',
      { originalname: mojibakeName, buffer: Buffer.from('%PDF-1.4 Vietnamese CV') },
      jest.fn(async () => undefined),
    );

    expect(res.originalFilename).toBe('PHẠM CÔNG SỸ.pdf');
  });

  it('enforces strict CV ownership on read and delete', async () => {
    prismaMock.cv.findUnique.mockResolvedValueOnce(null);
    await expect(service.findOneWithOwnership('missing', candidate)).rejects.toThrow(
      NotFoundException,
    );

    prismaMock.cv.findUnique.mockResolvedValueOnce({
      id: 'cv-2',
      userId: 'other-user',
      storageKey: 'cvs/other/x.pdf',
    });
    await expect(service.findOneWithOwnership('cv-2', candidate)).rejects.toThrow(
      ForbiddenException,
    );

    prismaMock.cv.findUnique.mockResolvedValueOnce({
      id: 'cv-1',
      userId: 'cand-1',
      storageKey: 'cvs/cand-1/x.pdf',
    });
    const removed = await service.remove('cv-1', candidate);
    expect(removed).toEqual({ deleted: true, id: 'cv-1' });
    expect(storageMock.deleteObject).toHaveBeenCalledWith('cvs/cand-1/x.pdf');
  });

  it('processes CV analysis asynchronously and persists skills and match results', async () => {
    prismaMock.cv.findUnique.mockResolvedValueOnce({
      id: 'cv-1',
      storageKey: 'cvs/cand-1/x.pdf',
      mimeType: 'application/pdf',
    });
    prismaMock.skill.upsert.mockResolvedValue({ id: 1 });
    prismaMock.job.findMany.mockResolvedValueOnce([
      {
        id: 'job-1',
        title: 'NestJS Dev',
        description: 'Build API',
        requirements: 'NestJS',
        minYearsExp: 1,
        jobSkills: [{ isRequired: true, skill: { name: 'NestJS' } }],
      },
    ]);

    await service.processCvAnalysis('cv-1');

    expect(prismaMock.matchResult.upsert).toHaveBeenCalledTimes(1);
    expect(prismaMock.cv.update).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { id: 'cv-1' },
        data: expect.objectContaining({ parseStatus: CvParseStatus.COMPLETED }),
      }),
    );
  });
});
