import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ApplicationStatus, JobStatus, Role } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ApplicationsService, extractRecruiterEmail } from './applications.service';

describe('ApplicationsService', () => {
  const prismaMock = {
    user: { findUnique: jest.fn() },
    job: { findUnique: jest.fn() },
    cv: { findUnique: jest.fn(), findFirst: jest.fn() },
    auditLog: { create: jest.fn() },
    application: {
      findUnique: jest.fn(),
      create: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
    },
  };

  let service: ApplicationsService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ApplicationsService(prismaMock as unknown as PrismaService);
  });

  it('prevents applying to closed jobs, foreign CVs, or duplicate applications', async () => {
    prismaMock.job.findUnique.mockResolvedValueOnce({ id: 'j1', status: JobStatus.CLOSED });
    await expect(service.apply('cand-1', { jobId: 'j1' })).rejects.toThrow(NotFoundException);

    prismaMock.job.findUnique.mockResolvedValueOnce({ id: 'j1', status: JobStatus.PUBLISHED });
    prismaMock.cv.findUnique.mockResolvedValueOnce({ id: 'cv-1', userId: 'other-user' });
    await expect(service.apply('cand-1', { jobId: 'j1', cvId: 'cv-1' })).rejects.toThrow(
      ForbiddenException,
    );

    prismaMock.job.findUnique.mockResolvedValueOnce({ id: 'j1', status: JobStatus.PUBLISHED });
    prismaMock.application.findUnique.mockResolvedValueOnce({ id: 'existing' });
    await expect(service.apply('cand-1', { jobId: 'j1' })).rejects.toThrow(ConflictException);
  });

  it('creates application and restricts status updates by role & ownership', async () => {
    prismaMock.job.findUnique.mockResolvedValueOnce({ id: 'j1', status: JobStatus.PUBLISHED });
    prismaMock.application.findUnique.mockResolvedValueOnce(null);
    prismaMock.application.create.mockResolvedValueOnce({ id: 'app-1', status: ApplicationStatus.APPLIED });

    const created = await service.apply('cand-1', { jobId: 'j1', coverLetter: 'Hello' });
    expect(created.id).toBe('app-1');

    // Candidate cannot promote self to OFFER
    prismaMock.application.findUnique.mockResolvedValueOnce({
      id: 'app-1',
      userId: 'cand-1',
      job: { createdById: 'hr-1' },
    });
    await expect(
      service.updateStatus(
        'app-1',
        { id: 'cand-1', email: 'c@a', fullName: 'C', role: Role.CANDIDATE },
        { status: ApplicationStatus.OFFER },
      ),
    ).rejects.toThrow(BadRequestException);

    // Other recruiter cannot update applicant status
    prismaMock.application.findUnique.mockResolvedValueOnce({
      id: 'app-1',
      userId: 'cand-1',
      job: { createdById: 'hr-1' },
    });
    await expect(
      service.updateStatus(
        'app-1',
        { id: 'hr-2', email: 'hr2@a', fullName: 'HR2', role: Role.RECRUITER },
        { status: ApplicationStatus.INTERVIEW },
      ),
    ).rejects.toThrow(ForbiddenException);

    // Owning recruiter updates to INTERVIEW
    prismaMock.application.findUnique.mockResolvedValueOnce({
      id: 'app-1',
      userId: 'cand-1',
      job: { createdById: 'hr-1' },
    });
    prismaMock.application.update.mockResolvedValueOnce({
      id: 'app-1',
      status: ApplicationStatus.INTERVIEW,
    });
    const updated = await service.updateStatus(
      'app-1',
      { id: 'hr-1', email: 'hr1@a', fullName: 'HR1', role: Role.RECRUITER },
      { status: ApplicationStatus.INTERVIEW, recruiterNote: 'Strong NestJS skills' },
    );
    expect(updated.status).toBe(ApplicationStatus.INTERVIEW);
  });

  it('extracts recruiter email and drafts/sends tailored outreach for candidate review', async () => {
    expect(extractRecruiterEmail('Send CV to careers@techviet.vn or noreply@example.com')).toBe(
      'careers@techviet.vn',
    );
    expect(extractRecruiterEmail('No email here')).toBeNull();

    prismaMock.user.findUnique.mockResolvedValueOnce({
      id: 'cand-1',
      fullName: 'Phạm Công Sỹ',
      email: 'sy@utc2.edu.vn',
      candidateProfile: { headline: 'Full-Stack Dev', yearsExperience: 1 },
    });
    prismaMock.job.findUnique.mockResolvedValueOnce({
      id: 'j1',
      title: 'Backend Intern',
      status: JobStatus.PUBLISHED,
      description: 'Apply via hr@goldenowl.vn for NestJS backend role.',
      requirements: 'TypeScript, NestJS, Docker',
      sourceUrl: 'https://forum.uit.edu.vn/t/1',
      company: { name: 'Golden Owl', description: '' },
      jobSkills: [
        { isRequired: true, skill: { name: 'NestJS' } },
        { isRequired: true, skill: { name: 'Docker' } },
      ],
    });
    prismaMock.cv.findFirst.mockResolvedValueOnce({
      id: 'cv-1',
      userId: 'cand-1',
      originalFilename: 'PHẠM CÔNG SỸ.pdf',
      cvSkills: [{ skill: { name: 'NestJS' } }],
    });

    const draft = await service.draftOutreach('cand-1', { jobId: 'j1' });
    expect(draft.hasContactEmail).toBe(true);
    expect(draft.recipientEmail).toBe('hr@goldenowl.vn');
    expect(draft.matchedSkills).toEqual(['NestJS']);
    expect(draft.missingSkills).toEqual(['Docker']);
    expect(draft.tailoredCvSummary).toContain('Golden Owl');

    prismaMock.job.findUnique.mockResolvedValueOnce({
      id: 'j1',
      status: JobStatus.PUBLISHED,
      company: { name: 'Golden Owl' },
    });
    prismaMock.cv.findUnique.mockResolvedValueOnce({ id: 'cv-1', userId: 'cand-1' });
    prismaMock.application.findUnique.mockResolvedValueOnce(null);
    prismaMock.application.create.mockResolvedValueOnce({
      id: 'app-2',
      status: ApplicationStatus.APPLIED,
    });
    prismaMock.auditLog.create.mockResolvedValueOnce({ id: 'log-1' });

    const sent = await service.sendOutreach('cand-1', {
      jobId: 'j1',
      cvId: 'cv-1',
      recipientEmail: 'hr@goldenowl.vn',
      subject: draft.subject,
      emailBody: draft.emailBody,
      tailoredCvSummary: draft.tailoredCvSummary,
    });
    expect(sent.deliveryMode).toBe('LOCAL_OUTBOX');
    expect(sent.mailtoUrl).toContain('mailto:hr%40goldenowl.vn');
  });
});
