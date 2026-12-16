import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CompaniesService, slugifyCompanyName } from './companies.service';

describe('CompaniesService', () => {
  const prismaMock = {
    company: {
      findUnique: jest.fn(),
      create: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
    },
  };

  let service: CompaniesService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new CompaniesService(prismaMock as unknown as PrismaService);
  });

  it('slugifies Vietnamese company names cleanly', () => {
    expect(slugifyCompanyName('Công Ty Công Nghệ Việt Nam!')).toBe('cong-ty-cong-nghe-viet-nam');
  });

  it('creates company with unique slug and appends suffix on collision', async () => {
    prismaMock.company.findUnique.mockResolvedValueOnce({ id: 'old' });
    prismaMock.company.create.mockResolvedValueOnce({ id: 'c1', slug: 'acme-123' });

    const created = await service.create('owner-1', { name: 'Acme' });
    expect(created.id).toBe('c1');
    expect(prismaMock.company.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ ownerId: 'owner-1', name: 'Acme' }),
      }),
    );
  });

  it('enforces ownership when updating a company', async () => {
    prismaMock.company.findUnique.mockResolvedValueOnce(null);
    await expect(
      service.update('c1', { id: 'u1', email: 'a@b', fullName: 'A', role: Role.RECRUITER }, {}),
    ).rejects.toThrow(NotFoundException);

    prismaMock.company.findUnique.mockResolvedValueOnce({ id: 'c1', ownerId: 'other' });
    await expect(
      service.update('c1', { id: 'u1', email: 'a@b', fullName: 'A', role: Role.RECRUITER }, {}),
    ).rejects.toThrow(ForbiddenException);

    prismaMock.company.findUnique.mockResolvedValueOnce({ id: 'c1', ownerId: 'u1' });
    prismaMock.company.update.mockResolvedValueOnce({ id: 'c1', name: 'Updated' });
    const res = await service.update(
      'c1',
      { id: 'u1', email: 'a@b', fullName: 'A', role: Role.RECRUITER },
      { name: 'Updated' },
    );
    expect(res.name).toBe('Updated');
  });

  it('lists all and own companies', async () => {
    prismaMock.company.findMany.mockResolvedValue([{ id: 'c1' }]);
    await expect(service.findAll()).resolves.toHaveLength(1);
    await expect(service.findMine('u1')).resolves.toHaveLength(1);
  });
});
