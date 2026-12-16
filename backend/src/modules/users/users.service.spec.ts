import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AccountStatus, Role } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { UsersService } from './users.service';

describe('UsersService', () => {
  const prismaMock = {
    user: {
      findUnique: jest.fn(),
      update: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
    },
    candidateProfile: {
      upsert: jest.fn(),
    },
    refreshToken: {
      updateMany: jest.fn(),
    },
    auditLog: {
      create: jest.fn(),
    },
  };

  let service: UsersService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new UsersService(prismaMock as unknown as PrismaService);
  });

  it('rejects invalid salary range on updateMyProfile', async () => {
    await expect(
      service.updateMyProfile('u1', { expectedSalaryMin: 30000000, expectedSalaryMax: 15000000 }),
    ).rejects.toThrow(BadRequestException);
  });

  it('updates profile and returns updated user', async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'u1',
      email: 'u1@test.com',
      fullName: 'New Name',
      role: Role.CANDIDATE,
      candidateProfile: { headline: 'Backend Dev' },
    });

    const res = await service.updateMyProfile('u1', {
      fullName: 'New Name',
      headline: 'Backend Dev',
      yearsExperience: 2,
    });

    expect(prismaMock.user.update).toHaveBeenCalledTimes(1);
    expect(prismaMock.candidateProfile.upsert).toHaveBeenCalledTimes(1);
    expect(res.fullName).toBe('New Name');
  });

  it('prevents Admin from modifying own status and revokes tokens when suspending a user', async () => {
    await expect(
      service.updateUserStatus('admin-1', 'admin-1', AccountStatus.SUSPENDED),
    ).rejects.toThrow(BadRequestException);

    prismaMock.user.findUnique.mockResolvedValueOnce(null);
    await expect(
      service.updateUserStatus('admin-1', 'missing', AccountStatus.SUSPENDED),
    ).rejects.toThrow(NotFoundException);

    prismaMock.user.findUnique.mockResolvedValueOnce({ id: 'u2' });
    prismaMock.user.update.mockResolvedValueOnce({ id: 'u2', status: AccountStatus.SUSPENDED });

    const updated = await service.updateUserStatus('admin-1', 'u2', AccountStatus.SUSPENDED);
    expect(updated.status).toBe(AccountStatus.SUSPENDED);
    expect(prismaMock.refreshToken.updateMany).toHaveBeenCalled();
    expect(prismaMock.auditLog.create).toHaveBeenCalled();
  });

  it('lists users with pagination meta', async () => {
    prismaMock.user.findMany.mockResolvedValue([{ id: 'u1' }]);
    prismaMock.user.count.mockResolvedValue(1);

    const res = await service.listUsers(1, 10);
    expect(res.data).toHaveLength(1);
    expect(res.meta).toEqual({ page: 1, limit: 10, total: 1, totalPages: 1 });
  });
});
